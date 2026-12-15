import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCriteria, evaluate } from '../src/core.js';

const desc = `Intro\n\n## Acceptance Criteria\n\n- [ ] User can export CSV\n- [x] Export respects filters\n\nNotes follow.\n- not a criterion`;

test('parses only the criteria block', () => {
  assert.deepEqual(parseCriteria(desc).map((c) => c.text), ['User can export CSV', 'Export respects filters']);
});
test('needs reference and link on the same line', () => {
  const r = evaluate(desc, [{ author: 'a', body: 'AC-1 verified https://ci.example/run/1\nAC-2 looks fine' }]);
  assert.equal(r.status, 'UNPROVEN');
  assert.deepEqual(r.missing, [parseCriteria(desc)[1].id]);
});
test('proven when every criterion has a link', () => {
  assert.equal(evaluate(desc, [{ author: 'a', body: 'AC1, AC 2: https://x.example/p' }]).status, 'PROVEN');
});
test('AC text inside a URL is not a reference', () => {
  assert.deepEqual(evaluate(desc, [{ body: 'see https://x.example/AC-1' }]).missing, parseCriteria(desc).map(({ id }) => id));
});
test('no criteria is never proven', () => {
  assert.equal(evaluate('nothing here', []).status, 'NO_CRITERIA');
});

test('scopes each run of criterion IDs to the following URLs on the same line', () => {
  const result = evaluate(desc, [{ body: [
    'AC-1 [test](https://x.example/Test_(CSV)); AC-2 <https://x.example/filter/AC-1>',
    'AC-1 https://x.example/Test_(CSV)',
    '> AC-2 https://x.example/quoted',
    '~~~', 'AC-2 https://x.example/example', '~~~',
    'AC-999 https://x.example/unknown',
  ].join('\n') }]);
  assert.deepEqual(result.results.map(({ evidence }) => evidence.map(({ link }) => link)), [
    ['https://x.example/Test_(CSV)'], ['https://x.example/filter/AC-1'],
  ]);
});

test('parses numbered items, multiline scenarios, and table rows in reading order', () => {
  const criteria = parseCriteria([
    '```md', 'Acceptance criteria', '- Example to ignore', '```',
    '## Acceptance criteria', '1) Export CSV', '2. Preserve accents',
    'Scenario: Empty export', 'Given an empty list', 'When I export', 'Then I get only headers',
    'Given an invalid filter', 'When I export', 'Then Jira shows an error',
    '- Given an invoice with accents', '- When I export', '- Then I retain the accents',
    '| ID | Criterion | Notes |', '| --- | :--- | --- |', '| AC-9 | Keep the \\| delimiter | Pending |',
    '## Notes', '- Ignore this',
  ].join('\n'));
  assert.deepEqual(criteria.map(({ text }) => text), [
    'Export CSV',
    'Preserve accents',
    'Scenario: Empty export Given an empty list When I export Then I get only headers',
    'Given an invalid filter When I export Then Jira shows an error',
    'Given an invoice with accents When I export Then I retain the accents',
    'Keep the | delimiter',
  ]);
  assert.ok(criteria.every(({ id }) => /^AC-[0-9a-f]{8}$/.test(id)));
});

test('stable tags follow criteria through reordering and formatting changes', () => {
  const original = 'Acceptance criteria\n- Export CSV\n- Preserve Café accents';
  const [exportCsv, accents] = parseCriteria(original);
  assert.equal(exportCsv.id, 'AC-91f71c14');
  const reordered = 'Acceptance criteria\n1. Preserve  Cafe\u0301 accents\n2. [x] Export CSV';
  const csvLink = 'https://example.com/csv';
  const accentsLink = 'https://example.com/accents';
  const { results } = evaluate(reordered, [
    { body: `${exportCsv.id.toUpperCase()} ${csvLink}\n${accents.id} ${accentsLink}` },
  ]);
  assert.deepEqual(results.map(({ id, evidence }) => [id, evidence[0]?.link]), [
    [accents.id, accentsLink], [exportCsv.id, csvLink],
  ]);
});

test('editing a scenario step retires only that criterion tag', () => {
  const original = 'Acceptance criteria\n- Export CSV\nGiven a valid filter\nWhen I export\nThen I get matching invoices';
  const [exportCsv, filter] = parseCriteria(original);
  const { results, missing } = evaluate(original.replace('matching invoices', 'all invoices'), [
    { body: `${exportCsv.id} https://example.com/csv\n${filter.id} https://example.com/filter` },
  ]);
  assert.equal(results[0].id, exportCsv.id);
  assert.notEqual(results[1].id, filter.id);
  assert.deepEqual(missing, [results[1].id]);
});

test('legacy tags resolve a unique current row only when legacy matching is allowed', () => {
  const description = 'Acceptance criteria\n- One\n- Two\n-  Two';
  const [one, two] = parseCriteria(description);
  const { results } = evaluate(description, [
    { body: 'AC1 https://example.com/legacy; AC-2 AC-3 AC-4 https://example.com/ambiguous' },
    { body: `AC 1 https://example.com/stale; ${one.id} https://example.com/stable`, allowLegacy: false },
    { body: `${two.id} https://example.com/duplicate` },
  ]);
  assert.deepEqual(results.map(({ evidence }) => evidence.map(({ link }) => link)), [
    ['https://example.com/legacy', 'https://example.com/stable'], [], [],
  ]);
  assert.deepEqual(results.map(({ ambiguousId }) => ambiguousId), [false, true, true]);
});
