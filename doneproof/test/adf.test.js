import test from 'node:test';
import assert from 'node:assert/strict';
import { adfToText } from '../src/adf.js';
import { evaluate } from '../src/core.js';

const p = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
const doc = { type: 'doc', version: 1, content: [
  p('Context paragraph'),
  { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Acceptance criteria' }] },
  { type: 'bulletList', content: [
    { type: 'listItem', content: [p('Export CSV')] },
    { type: 'listItem', content: [p('Respects filters')] } ] },
  p('Out of scope: PDF'),
]};

test('ADF description feeds the parser', () => {
  const r = evaluate(adfToText(doc), []);
  assert.equal(r.total, 2);
  assert.deepEqual(r.results.map((x) => x.text), ['Export CSV', 'Respects filters']);
});

test('task list and link marks survive', () => {
  const d = { type: 'doc', content: [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Definition of Done' }] },
    { type: 'taskList', content: [{ type: 'taskItem', attrs: { state: 'DONE' }, content: [{ type: 'text', text: 'Tests green' }] }] } ] };
  assert.match(adfToText(d), /- \[x\] Tests green/);
  const c = { type: 'doc', content: [{ type: 'paragraph', content: [
    { type: 'text', text: 'AC-1 proof ' }, { type: 'text', text: 'run', marks: [{ type: 'link', attrs: { href: 'https://ci.example/1' } }] } ] }] };
  assert.equal(adfToText(c), 'AC-1 proof run https://ci.example/1');
});

test('ADF comment with smart link proves a criterion', () => {
  const comment = { type: 'doc', content: [{ type: 'paragraph', content: [
    { type: 'text', text: 'AC-1 done ' }, { type: 'inlineCard', attrs: { url: 'https://bitbucket.org/x/pull-requests/7' } } ] }] };
  const r = evaluate(adfToText(doc), [{ author: 'a', body: adfToText(comment) }]);
  assert.deepEqual(r.missing, [r.results[1].id]);
});
