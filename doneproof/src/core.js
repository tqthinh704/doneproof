// DoneProof core: does each acceptance criterion of a Jira issue have evidence? Pure functions, no Forge imports.
const HEADING = /^\s*(?:#{1,6}\s*|h[1-6]\.\s*)?\**\s*(acceptance criteria|definition of done)\s*\**\s*:?\s*\**\s*$/i;
const ITEM = /^\s*(?:[-*•]|\d+[.)])\s+(?:\[[ xX]?\]\s*)?(.+?)\s*$/;
const REF = /\bAC[- ]?(\d+)\b/gi;
const PROOF = /https?:\/\/\S+/i;

export function parseCriteria(text = '') {
  const out = [];
  let inside = false;
  for (const line of text.split(/\r?\n/)) {
    if (HEADING.test(line)) { inside = true; continue; }
    if (!inside || !line.trim()) continue;
    const m = line.match(ITEM);
    if (m) out.push({ id: out.length + 1, text: m[1] });
    else inside = false;
  }
  return out;
}

// A comment proves AC-n only when it names AC-n AND carries a link on the same line.
export function matchEvidence(criteria, comments = []) {
  return criteria.map((c) => {
    const evidence = [];
    for (const { author, body = '' } of comments) {
      for (const line of body.split(/\r?\n/)) {
        const link = line.match(PROOF);
        if (!link) continue;
        const ids = [...line.replace(/https?:\/\/\S+/gi, '').matchAll(REF)].map((m) => Number(m[1]));
        if (ids.includes(c.id)) evidence.push({ author, link: link[0] });
      }
    }
    return { ...c, evidence, proven: evidence.length > 0 };
  });
}

export function evaluate(description, comments) {
  const results = matchEvidence(parseCriteria(description), comments);
  const missing = results.filter((r) => !r.proven).map((r) => r.id);
  const status = !results.length ? 'NO_CRITERIA' : missing.length ? 'UNPROVEN' : 'PROVEN';
  return { status, total: results.length, missing, results };
}
