import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectEvidence, inspectResults } from '../src/inspect.js';
import { evaluate } from '../src/core.js';

const api = {
  'https://api.github.com/repos/a/b/pulls/1': { title: 'CSV export', state: 'closed', merged_at: '2026-11-01', changed_files: 4, body: 'Adds export' },
  'https://api.github.com/repos/a/b/pulls/2': { title: 'Filters', state: 'open', merged_at: null },
  'https://api.github.com/repos/a/b/actions/runs/9': { name: 'CI', status: 'completed', conclusion: 'failure' },
};
const fetchers = {
  json: async (u) => { if (!api[u]) throw new Error('404'); return api[u]; },
  confluencePage: async () => ({ title: 'Test plan', text: 'Large export tested with 50k rows' }),
  jiraIssue: async () => ({ status: 'Done', statusCategory: 'done', summary: 'QA' }),
};

test('merged PR is strong, open PR weak, failed CI bad', async () => {
  assert.equal((await inspectEvidence('https://github.com/a/b/pull/1', fetchers)).strength, 'strong');
  assert.equal((await inspectEvidence('https://github.com/a/b/pull/2', fetchers)).strength, 'weak');
  assert.equal((await inspectEvidence('https://github.com/a/b/actions/runs/9', fetchers)).strength, 'bad');
  assert.equal((await inspectEvidence('https://github.com/a/b/pull/404', fetchers)).state, 'unreachable');
  const page = await inspectEvidence('https://x.atlassian.net/wiki/spaces/E/pages/5', fetchers);
  assert.equal(page.strength, 'weak');
  assert.match(page.detail, /50k rows/);
});

test('an unresolved failure takes priority over a passing signal and cites the failing item', async () => {
  const failing = 'https://github.com/a/b/actions/runs/9';
  const r = evaluate('Acceptance criteria\n- Export', [{ body: `AC-1 https://github.com/a/b/pull/1 ${failing}` }]);
  const out = await inspectResults(r.results, fetchers);
  assert.equal(out.results[0].verdict, 'contradicted');
  assert.match(out.results[0].reason, /conflicts/);
  assert.equal(out.results[0].citation.link, failing);
  assert.match(out.results[0].citation.summary, /run 9: failure/);
});

test('verdicts per criterion', async () => {
  const desc = '## Acceptance criteria\n- one\n- two\n- three\n- four';
  const r = evaluate(desc, [{ author: 'q', body: 'AC-1 https://github.com/a/b/pull/1\nAC-2 https://github.com/a/b/pull/2\nAC-3 https://github.com/a/b/actions/runs/9' }]);
  const out = await inspectResults(r.results, fetchers);
  assert.deepEqual(out.results.map((x) => x.verdict), ['proven', 'weak', 'contradicted', 'missing']);
  assert.equal(out.status, 'UNPROVEN');
  assert.deepEqual(out.missing, r.results.slice(1).map(({ id }) => id));
});
