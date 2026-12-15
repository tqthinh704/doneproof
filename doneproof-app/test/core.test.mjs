import assert from 'node:assert/strict';
import test from 'node:test';
import { adfToText } from '../src/core/adf.js';
import { evaluate, parseCriteria } from '../src/core/core.js';
import { draftCriteriaMarkdown } from '../src/core/draft.js';
import { inspectEvidence, inspectResults } from '../src/core/inspect.js';

test('empty, whitespace-only, and unstructured descriptions have no criteria', () => {
  for (const description of [null, '', '  \n  ', 'Export invoices.', 'Acceptance criteria:\n\n', 'Acceptance criteria:\n- [ ]']) {
    assert.equal(evaluate(adfToText(description), []).status, 'NO_CRITERIA');
  }
  assert.equal(evaluate('', [{ body: 'AC-1 https://example.com/test' }]).total, 0);
});

test('reads localized headings and preserves Unicode and hard breaks in ADF list items', () => {
  const text = (value) => ({ type: 'text', text: value });
  const description = { type: 'doc', version: 1, content: [
    { type: 'heading', attrs: { level: 2 }, content: [text('Tiêu chí chấp nhận：')] },
    { type: 'bulletList', content: [
      { type: 'listItem', content: [{ type: 'paragraph', content: [text('Xuất hóa đơn'), { type: 'hardBreak' }, text('giữ nguyên tiếng Việt ✅')] }] },
    ] },
    { type: 'heading', attrs: { level: 2 }, content: [text('Notes')] },
    { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [text('Skip this')] }] }] },
  ] };
  assert.deepEqual(parseCriteria(adfToText(description)).map(({ text }) => text), ['Xuất hóa đơn giữ nguyên tiếng Việt ✅']);
  assert.equal(parseCriteria('## 受け入れ条件\n- CSVに日本語が含まれる')[0].text, 'CSVに日本語が含まれる');
  assert.equal(parseCriteria('h2. **Definition of done:**\n• The report loads')[0].text, 'The report loads');
  assert.equal(parseCriteria(adfToText({ type: 'codeBlock', content: [text('Acceptance criteria\n- Example')] })).length, 0);
});

test('drafts 3–5 bounded, well-formed suggestions from empty, non-English, or very long issue text', () => {
  const description = `${'長'.repeat(31000)}\nExport filtered invoices`;
  for (const [summary, detail] of [['', ''], ['出力', ''], [`${'字'.repeat(99)}😀`, description]]) {
    const markdown = draftCriteriaMarkdown(summary, detail);
    const criteria = parseCriteria(markdown);
    assert.ok(criteria.length >= 3 && criteria.length <= 5);
    assert.ok(criteria.every(({ text }) => text.length < 300 && text.isWellFormed()));
    assert.equal(markdown, draftCriteriaMarkdown(summary, detail));
  }
  assert.match(draftCriteriaMarkdown('出力'), /出力/);
  assert.match(draftCriteriaMarkdown('', description), /filtered invoices/);
  assert.equal(parseCriteria(`${description}\n## Acceptance criteria\n- Tail criterion`)[0].text, 'Tail criterion');
});

test('matches every same-line URL once and ignores IDs embedded in URLs or on another line', () => {
  const result = evaluate('Acceptance criteria\n- One\n- Two', [
    { author: 'Reviewer', body: 'AC-1 (https://example.com/a), https://example.com/b/AC-2\nAC-2\nhttps://example.com/c' },
    { author: 'Other', body: 'AC-1 https://example.com/a' },
    { author: 'Other', body: null },
  ]);
  assert.deepEqual(result.results[0].evidence, [
    { author: 'Reviewer', link: 'https://example.com/a' },
    { author: 'Reviewer', link: 'https://example.com/b/AC-2' },
  ]);
  assert.deepEqual(result.results[1].evidence, []);
});

test('parses native ADF tables with Given, When and Then columns', () => {
  const paragraph = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
  const row = (type, ...cells) => ({
    type: 'tableRow',
    content: cells.map((text) => ({ type, content: [paragraph(text)] })),
  });
  const doc = { type: 'doc', content: [
    paragraph('Acceptance criteria'),
    { type: 'table', content: [
      row('tableHeader', 'ID', 'Given', 'When', 'Then'),
      row('tableCell', '8', 'a CSV with Nguyễn', 'it is read', 'the accents survive'),
    ] },
    paragraph('Background'),
    { type: 'table', content: [row('tableCell', 'Ignore', 'this')] },
  ] };
  assert.deepEqual(parseCriteria(adfToText(doc)).map(({ text }) => text), ['Given a CSV with Nguyễn When it is read Then the accents survive']);
});

test('keeps adjacent ADF smart cards separate and skips example or quoted links', () => {
  const text = (value) => ({ type: 'text', text: value });
  const card = (url) => ({ type: 'inlineCard', attrs: { url } });
  const comment = { type: 'doc', content: [
    { type: 'codeBlock', content: [text('AC-2 https://example.com/example')] },
    { type: 'blockquote', content: [{ type: 'paragraph', content: [text('AC-1 https://example.com/quoted')] }] },
    { type: 'paragraph', content: [
      text('AC-1'), card('https://example.com/a'), card('https://example.com/b'),
      text('AC-2'), card('https://example.com/c'),
    ] },
  ] };
  const result = evaluate('Acceptance criteria\n- One\n- Two', [{ body: adfToText(comment) }]);
  assert.deepEqual(result.results.map(({ evidence }) => evidence.map(({ link }) => link)), [
    ['https://example.com/a', 'https://example.com/b'], ['https://example.com/c'],
  ]);
});

test('proven, contradicted, weak and missing reflect facts and permissions', async () => {
  const result = evaluate('Acceptance criteria\n- One\n- Two\n- Three\n- Four', [
    { body: 'AC-1 https://github.com/a/b/pull/1\nAC-2 https://github.com/a/b/actions/runs/2 https://example.com\nAC-3 https://github.com/a/b/pull/3' },
  ]);
  const checked = await inspectResults(result.results, {
    json: async (url) => {
      if (url.endsWith('/3')) throw Object.assign(new Error('private provider response'), { status: 403 });
      if (url.endsWith('/2')) return { status: 'completed', conclusion: 'failure', name: 'CI' };
      return { state: 'closed', merged_at: '2026-11-01', title: 'Merged change' };
    },
  });
  assert.deepEqual(checked.results.map(({ verdict }) => verdict), ['proven', 'contradicted', 'weak', 'missing']);
  assert.match(checked.results[2].evidence[0].summary, /access is restricted/);
  for (const status of [404, 429, 503]) {
    const evidence = await inspectEvidence('https://github.com/a/b/pull/3', {
      json: async () => { throw Object.assign(new Error('lookup failed'), { status }); },
    });
    assert.equal(evidence.strength, 'weak');
  }
});

test('inspects at most 24 distinct links and reuses an inspection across criteria', async () => {
  const links = Array.from({ length: 25 }, (_, i) => `https://github.com/owner/repo/pull/${i + 1}`);
  const { results } = evaluate('Acceptance criteria\n- One\n- Two', links.map((link) => ({ body: `AC-1 AC-2 ${link}` })));
  let requests = 0;
  const checked = await inspectResults(results, { json: async () => { requests++; return { state: 'open' }; } });
  assert.equal(requests, 24);
  assert.equal(checked.results[1].evidence[24].state, 'unverified');
});
