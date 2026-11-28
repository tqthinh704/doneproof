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
  assert.deepEqual(r.missing, [2]);
});
test('proven when every criterion has a link', () => {
  assert.equal(evaluate(desc, [{ author: 'a', body: 'AC1, AC 2: https://x.example/p' }]).status, 'PROVEN');
});
test('AC text inside a URL is not a reference', () => {
  assert.deepEqual(evaluate(desc, [{ body: 'see https://x.example/AC-1' }]).missing, [1, 2]);
});
test('no criteria is never proven', () => {
  assert.equal(evaluate('nothing here', []).status, 'NO_CRITERIA');
});
