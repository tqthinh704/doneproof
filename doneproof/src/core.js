// DoneProof core: does each acceptance criterion of a Jira issue have evidence? Pure functions, no Forge imports.
import { createHash } from 'node:crypto';

const HEADINGS = new Set([
  'acceptance criteria', 'definition of done', 'tiêu chí chấp nhận',
  'criterios de aceptación', 'critères d’acceptation', '受け入れ条件', '验收标准',
]);
const ITEM = /^(?:[-*•]|\d+[.)、])\s+(.+)$/;
const CHECKBOX = /^\[[ xX]?\](?:\s+|$)/;
const GWT = /^(given|when|then|and|but)\b\s+\S/i;
const SCENARIO = /^(?:scenario(?: outline)?|example):\s*\S/i;
const SECTION = /^(?:#{1,6}\s|h[1-6]\.\s)/i;
const FENCE = /^(?:`{3,}|~{3,})/;
// The fixed-width, hyphenated form takes priority even if its hash is all digits.
const EVIDENCE_TOKEN = /https?:\/\/[^\s<>"`|]+|\bAC(?:-([0-9a-f]{8})|[- ]?(\d+))\b/gi;
const TABLE_COLUMN = /^(?:acceptance criteria|criterion|criteria|scenario|requirement|expected (?:result|outcome|behavior))$/i;

export function parseCriteria(text = '') {
  const out = [];
  let inside = false;
  let fence;
  let previous;
  let table;
  const add = (text) => {
    previous = { text };
    out.push(previous);
  };
  const lines = (text ?? '').split(/\r?\n/);
  for (const [index, rawLine] of lines.entries()) {
    const line = rawLine.trim();
    const marker = line.match(FENCE)?.[0][0];
    if (marker) {
      if (!fence) fence = marker;
      else if (fence === marker) fence = undefined;
      inside = false;
      continue;
    }
    if (fence) continue;
    const heading = line.replace(/^(?:#{1,6}|h[1-6]\.)\s*/i, '')
      .replace(/\*/g, '').trim().replace(/[:：]$/, '').trim()
      .normalize('NFC').toLowerCase().replace(/'/g, '’');
    if (HEADINGS.has(heading)) {
      inside = true;
      previous = undefined;
      table = undefined;
      continue;
    }
    if (!inside || !line) continue;
    const pipeTable = line.startsWith('|') && line.endsWith('|');
    const looseTable = /\s\|\s/.test(line) && (table || /^\s*:?-{2,}:?\s*\|/.test(lines[index + 1] ?? ''));
    if (pipeTable || looseTable) {
      const cells = line.replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/)
        .map((cell) => cell.replace(/\\\|/g, '|').trim());
      if (cells.every((cell) => /^:?-{2,}:?$/.test(cell))) continue;
      if (!table) {
        const names = cells.map((cell) => cell.replace(/\*/g, '').trim().toLowerCase());
        const steps = ['given', 'when', 'then'].map((name) => names.indexOf(name));
        const criterion = names.findIndex((name) => TABLE_COLUMN.test(name));
        const header = names.some((name) => /^(?:id|ac|ac id|status|notes|evidence|test|#)$/.test(name));
        table = steps.every((index) => index >= 0) ? { steps } : { criterion };
        if (table.steps || criterion >= 0 || header) continue;
      }
      const parts = table.steps
        ? table.steps.map((index, i) => cells[index] && `${['Given', 'When', 'Then'][i]} ${cells[index]}`)
        : table.criterion >= 0 ? [cells[table.criterion]]
          : cells.filter((cell) => !/^(?:AC[- ]?)?\d+[.)]?$/i.test(cell));
      const item = parts.filter(Boolean).join(' ');
      if (item) add(item);
      continue;
    }
    table = undefined;
    const m = line.match(ITEM);
    if (m) {
      const item = m[1].replace(CHECKBOX, '').trim();
      if (!item) { previous = undefined; continue; }
      if (previous && /^[-*•]/.test(line) && /^(?:when|then|and|but)\b\s+\S/i.test(item) && /^given\b/i.test(previous.text)) {
        previous.text += ` ${item}`;
      } else add(item);
    } else if (SCENARIO.test(line) || /^given\b\s+\S/i.test(line)) {
      if (previous && SCENARIO.test(previous.text) && !/\bGiven\s/i.test(previous.text)
          && /^given\b/i.test(line)) previous.text += ` ${line}`;
      else add(line);
    } else if (previous && !SECTION.test(line) && (GWT.test(line) || /^\s{2,}\S/.test(rawLine))) {
      previous.text += ` ${line}`;
    } else {
      inside = false;
    }
  }
  // Hash the complete criterion, including any scenario steps or continuation lines.
  return out.map(({ text }) => {
    const normalized = text.normalize('NFC').replace(/\s+/g, ' ').trim();
    const hash = createHash('sha256').update(normalized).digest('hex').slice(0, 8);
    return { id: `AC-${hash}`, text };
  });
}

function* evidenceLines(body) {
  let fence;
  for (const line of (body ?? '').split(/\r?\n/)) {
    const marker = line.trim().match(FENCE)?.[0][0];
    if (marker) {
      if (!fence) fence = marker;
      else if (marker === fence) fence = undefined;
    } else if (!fence && !/^\s*>/.test(line)) {
      yield line.matchAll(EVIDENCE_TOKEN);
    }
  }
}

export function hasLegacyTag(body) {
  for (const tokens of evidenceLines(body)) {
    let positional = false;
    for (const [, hash, position] of tokens) {
      if (position !== undefined) positional = true;
      else if (hash === undefined && positional) return true;
    }
  }
  return false;
}

// Within one line, a run of IDs applies to the links that follow it.
// Snapshot callers can resolve positional tags directly. Callers with edit history
// set allowLegacy to false when the comment's original position cannot be verified.
export function matchEvidence(criteria, comments = []) {
  const byId = new Map();
  for (const { id } of criteria) {
    // Identical normalized text and short-hash collisions cannot identify a single row.
    byId.set(id, byId.has(id) ? null : new Map());
  }
  if (!byId.size) return [];
  for (const { author, body, allowLegacy = true } of comments) {
    for (const tokens of evidenceLines(body)) {
      const ids = new Set();
      let sawLink = false;
      for (const [token, hash, position] of tokens) {
        if (hash !== undefined || position !== undefined) {
          if (sawLink) ids.clear();
          const id = hash !== undefined ? `AC-${hash.toLowerCase()}`
            : allowLegacy ? criteria[Number(position) - 1]?.id : undefined;
          if (id) ids.add(id);
          sawLink = false;
          continue;
        }
        sawLink = true;
        // Trim sentence and Markdown punctuation, preserving balanced URL parentheses.
        let link = token.replace(/[.,;!?\]}]+$/, '');
        const excess = (link.match(/\)/g)?.length ?? 0) - (link.match(/\(/g)?.length ?? 0);
        for (let i = 0; i < excess && link.endsWith(')'); i++) link = link.slice(0, -1);
        if (link.length > 2048) continue;
        try {
          const url = new URL(link);
          if (url.username || url.password) continue;
        } catch {
          continue;
        }
        for (const criterionId of ids) {
          const evidence = byId.get(criterionId);
          if (!evidence) continue;
          if (!evidence.has(link)) evidence.set(link, { author, link });
        }
      }
    }
  }
  return criteria.map((c) => {
    const links = byId.get(c.id);
    const evidence = links ? [...links.values()] : [];
    return { ...c, ambiguousId: links === null, evidence, proven: evidence.length > 0 };
  });
}

export function evaluate(description, comments) {
  const results = matchEvidence(parseCriteria(description), comments);
  const missing = results.filter((r) => !r.proven).map((r) => r.id);
  const status = !results.length ? 'NO_CRITERIA' : missing.length ? 'UNPROVEN' : 'PROVEN';
  return { status, total: results.length, missing, results };
}
