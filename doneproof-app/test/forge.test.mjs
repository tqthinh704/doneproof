import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { adfToText } from '../src/core/adf.js';
import { parseCriteria } from '../src/core/core.js';

// Exercise the deployed entry point with doubles only at the Forge API boundary.
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    const sources = {
      '@forge/api': `
        export default { asUser: () => globalThis.doneProofUser, asApp: () => {
          throw new Error('DoneProof requests must use the current user');
        } };
        export const route = String.raw;
        export const fetch = (...args) => globalThis.doneProofFetch(...args);
      `,
      '@forge/resolver': `
        export default class Resolver {
          definitions = {};
          define(key, handler) { this.definitions[key] = handler; }
          getDefinitions() { return this.definitions; }
        }
      `,
    };
    return Object.hasOwn(sources, specifier)
      ? { url: 'data:text/javascript,' + encodeURIComponent(sources[specifier]), shortCircuit: true }
      : nextResolve(specifier, context);
  },
});
const { handler, verifyAction, insertCriteriaAction } = await import('../src/index.js');
hooks.deregister();

const context = { extension: { issue: { key: 'd-1' } } };
const response = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });
const issue = (description, summary = 'Export filtered invoices') => response(200, { fields: { description, summary } });
const twoCriteria = 'Acceptance criteria\n- One\n- Two';
const [{ id: oneTag }, { id: twoTag }] = parseCriteria(twoCriteria);

test('panel previews empty description and Rovo inserts the same draft exactly once', async () => {
  let description = null;
  let writes = 0;
  globalThis.doneProofUser = { requestJira: async (path, options) => {
    if (options.method === 'PUT') {
      assert.equal(path, '/rest/api/3/issue/D-1');
      description = JSON.parse(options.body).fields.description;
      writes++;
      return response(204);
    }
    assert.equal(path, '/rest/api/3/issue/D-1?fields=description,summary');
    return issue(description);
  } };
  const panel = await handler.check({ context });
  const rovo = await verifyAction({ context: { jira: { issueKey: 'D-1' } } });
  assert.equal(panel.status, 'NO_CRITERIA');
  assert.equal(rovo.draft, panel.draft);
  assert.equal((await insertCriteriaAction({ issueKey: 'D-1' })).status, 'draft_changed');
  const payload = { issueKey: 'd-1', draftVersion: rovo.draftVersion };
  assert.equal((await insertCriteriaAction(payload)).status, 'inserted');
  assert.deepEqual(parseCriteria(adfToText(description)), parseCriteria(panel.draft));
  assert.equal((await insertCriteriaAction(payload)).status, 'already_has_criteria');
  assert.equal(writes, 1);
});

test('panel rejects a stale draft and preserves the latest formatted description on confirmation', async () => {
  const original = Object.freeze({
    type: 'paragraph',
    content: [{ type: 'text', text: 'Xuất hóa đơn ✅', marks: [{ type: 'strong' }] }],
  });
  const description = { type: 'doc', version: 1, content: Object.freeze([original]) };
  let summary = 'Upload invoices';
  let updated;
  globalThis.doneProofUser = { requestJira: async (_path, options) => {
    if (options.method !== 'PUT') return issue(description, summary);
    updated = JSON.parse(options.body).fields.description;
    return response(204);
  } };
  const before = await handler.check({ context });
  summary = 'Export invoices';
  const stale = await handler.insertCriteria({ context, payload: { draftVersion: before.draftVersion } });
  assert.equal(stale.status, 'draft_changed');
  assert.equal(updated, undefined);
  const after = await handler.check({ context });
  assert.equal((await handler.insertCriteria({ context, payload: { draftVersion: after.draftVersion } })).status, 'inserted');
  assert.deepEqual(updated.content[0], original);
  assert.equal(updated.content.length, 3);
});

test('panel and Rovo return errors for unreadable Jira issues and weak verdicts for unreadable comments', async () => {
  for (const status of [401, 403, 404, 429, 503]) {
    globalThis.doneProofUser = { requestJira: async () => response(status) };
    const rovo = await verifyAction({ issueKey: 'D-1' });
    assert.equal(rovo.status, 'error');
    assert.deepEqual(await handler.check({ context }), rovo);
    assert.ok(rovo.message);
    assert.equal(rovo.criteria, undefined);
  }
  globalThis.doneProofUser = { requestJira: async (path) => path.includes('/comment')
    ? response(403) : issue('Acceptance criteria\n- One') };
  const partial = await verifyAction({ issueKey: 'D-1' });
  assert.equal(partial.status, 'PARTIAL');
  assert.match(partial.commentWarning, /permission/);
  assert.equal(partial.criteria[0].verdict, 'weak');
  assert.equal((await handler.check({ context })).status, 'PARTIAL');
  assert.equal((await verifyAction({ issueKey: '../D-1' })).status, 'invalid');
});

test('keeps earlier citations when comment pagination is rate limited', async () => {
  globalThis.doneProofUser = { requestJira: async (path) => {
    if (path.includes('startAt=0')) return response(200, {
      total: 2, comments: [{ body: `${oneTag} https://github.com/a/b/pull/1` }],
    });
    if (path.includes('startAt=1')) return response(429);
    return issue(twoCriteria);
  } };
  globalThis.doneProofFetch = async () => response(200, { state: 'closed', merged_at: '2026-11-01', title: 'Merged change' });
  const review = await verifyAction({ issueKey: 'D-1' });
  assert.equal(review.status, 'PARTIAL');
  assert.match(review.commentWarning, /rate limiting/);
  assert.deepEqual(review.criteria.map((row) => row.verdict), ['weak', 'weak']);
  assert.equal(review.criteria[0].evidence[0].link, 'https://github.com/a/b/pull/1');
  assert.match(review.criteria[0].evidence[0].facts, /merged/);
});

test('bounds Jira comment and criterion scans and reports omissions', async () => {
  let pages = 0;
  globalThis.doneProofUser = { requestJira: async (path) => {
    if (!path.includes('/comment')) return issue(`Acceptance criteria\n${Array.from({ length: 102 }, (_, i) => `- Requirement ${i}`).join('\n')}`);
    pages++;
    return response(200, { total: 1000, comments: [{ body: 'A note' }] });
  } };
  const panel = await handler.check({ context });
  assert.equal(pages, 5);
  assert.equal(panel.status, 'PARTIAL');
  assert.equal(panel.total, 102);
  assert.equal(panel.omittedCriteria, 2);
  assert.equal(panel.results.length, 100);
  assert.ok(panel.results.every(({ verdict }) => verdict === 'weak'));
});

test('rejects self citations and surfaces GitHub rate-limit responses as weak evidence', async () => {
  globalThis.doneProofUser = { requestJira: async (path) => {
    if (path.includes('serverInfo')) return response(200, { baseUrl: 'https://local.atlassian.net' });
    if (path.includes('/comment')) return response(200, {
      total: 1, comments: [{ body: `${oneTag} https://local.atlassian.net/browse/D-1; ${twoTag} https://github.com/a/b/pull/4` }],
    });
    return issue(twoCriteria);
  } };
  globalThis.doneProofFetch = async () => ({
    ...response(403), headers: new Headers({ 'x-ratelimit-remaining': '0' }),
  });
  const review = await verifyAction({ issueKey: 'D-1' });
  assert.deepEqual(review.criteria.map((row) => row.verdict), ['weak', 'weak']);
  assert.match(review.criteria[0].evidence[0].facts, /own evidence/);
  assert.match(review.criteria[1].evidence[0].facts, /rate limit/);
});

test('panel preserves Forge consent and Rovo returns recoverable auth and update errors', async () => {
  const auth = Object.assign(new Error('private internal details'), { name: 'NEEDS_AUTHENTICATION_ERR', status: 401 });
  globalThis.doneProofUser = { requestJira: async () => { throw auth; } };
  await assert.rejects(handler.check({ context }), { name: auth.name });
  const denied = await verifyAction({ issueKey: 'D-1' });
  assert.match(denied.message, /Authorize DoneProof/);
  assert.doesNotMatch(denied.message, /private internal details/);
  for (const [status, guidance] of [[403, /permission to edit/], [400, /rejected the updated description/], [413, /has room/]]) {
    globalThis.doneProofUser = { requestJira: async (_path, options) => options.method === 'PUT'
      ? response(status) : issue('Background only') };
    const { draftVersion } = await verifyAction({ issueKey: 'D-1' });
    const result = await insertCriteriaAction({ issueKey: 'D-1', draftVersion });
    assert.equal(result.status, 'error');
    assert.match(result.message, guidance);
  }
});

test('checks same-site evidence as the current user and does not resolve foreign issue keys or page IDs', async () => {
  const requests = [];
  globalThis.doneProofUser = {
    requestJira: async (path) => {
      requests.push(path);
      if (path.includes('serverInfo')) return response(200, { baseUrl: 'https://local.atlassian.net' });
      if (path.includes('startAt=0')) return response(200, { comments: [
        { body: `${oneTag} https://foreign.atlassian.net/browse/D-2 https://foreign.atlassian.net/wiki/spaces/SPACE/pages/42` },
      ], total: 2 });
      if (path.includes('startAt=1')) return response(200, { comments: [
        { body: `${twoTag} https://local.atlassian.net/browse/D-3 https://local.atlassian.net/wiki/spaces/SPACE/pages/99` },
      ], total: 2 });
      if (path.includes('/D-3?')) return response(200, { fields: { summary: 'QA sign-off', status: { name: 'Done', statusCategory: { key: 'done' } } } });
      return issue(twoCriteria);
    },
    requestConfluence: async (path) => { requests.push(path); return response(403); },
  };
  const review = await verifyAction({ issueKey: 'D-1' });
  assert.deepEqual(review.criteria.map(({ verdict }) => verdict), ['weak', 'proven']);
  assert.match(review.criteria[0].evidence[0].facts, /outside this Jira site/);
  assert.match(review.criteria[1].evidence[1].facts, /access is restricted/);
  assert.equal(requests.filter((path) => path.includes('serverInfo')).length, 1);
  assert.ok(requests.every((path) => !path.includes('D-2') && !path.includes('/42')));
});

test('Rovo exposes provider failures without leaking error details and bounds long responses', async () => {
  const desc = `Acceptance criteria\n${Array.from({ length: 20 }, (_, i) => `- ${i.toString().padStart(2, '0')}${'長'.repeat(1498)}`).join('\n')}`;
  const [{ id }] = parseCriteria(desc);
  globalThis.doneProofUser = { requestJira: async (path) => path.includes('/comment')
    ? response(200, { total: 1, comments: [{ body: `${id} https://github.com/a/b/pull/1` }] })
    : issue(desc) };
  globalThis.doneProofFetch = async () => { throw new Error('provider internals'); };
  const rovo = await verifyAction({ issueKey: 'D-1' });
  assert.equal(rovo.total, 20);
  assert.ok(rovo.omittedCriteria > 0);
  assert.equal(rovo.criteria[0].textTruncated, true);
  assert.equal(rovo.criteria[0].verdict, 'weak');
  assert.doesNotMatch(JSON.stringify(rovo), /provider internals/);
  const panel = await handler.check({ context });
  assert.equal(panel.results.length, 20);
  assert.equal(panel.results.at(-1).text.length, 1500);
});

test('Rovo receives decisive links and discloses omitted evidence', async () => {
  const passing = 'https://github.com/a/b/actions/runs/1';
  const failing = 'https://github.com/a/b/actions/runs/2';
  const links = Array.from({ length: 13 }, (_, i) => `https://example.com/${i}`);
  const desc = 'Acceptance criteria\n- Exports respect filters';
  const [{ id }] = parseCriteria(desc);
  globalThis.doneProofUser = { requestJira: async (path) => path.includes('/comment')
    ? response(200, { total: 1, comments: [{ body: `${id} ${links.join(' ')} ${passing} ${failing}` }] })
    : issue(desc) };
  globalThis.doneProofFetch = async (url) => response(200, {
    name: 'CSV filter regression', status: 'completed', conclusion: url.endsWith('/2') ? 'failure' : 'success',
  });
  const review = await verifyAction({ issueKey: 'D-1' });
  const [row] = review.criteria;
  assert.equal(review.status, 'PARTIAL');
  assert.equal(row.verdict, 'contradicted');
  assert.match(row.reason, /conflicts/);
  assert.deepEqual(row.evidence.slice(0, 2).map(({ link }) => link), [failing, passing]);
  assert.equal(row.omittedEvidence, 11);
});

test('panel and Rovo retain stable evidence across reorder and text edits and reject stale legacy tags', async () => {
  let description = twoCriteria;
  const histories = [];
  let historyAvailable = true;
  const comments = [
    { created: '2026-11-01T12:00:00Z', body: 'AC-1 https://example.com/legacy' },
    { created: '2026-11-01T12:00:00Z', body: `${oneTag} https://example.com/one\n${twoTag} https://example.com/two` },
  ];
  globalThis.doneProofUser = { requestJira: async (path) => {
    if (path.includes('/comment')) return response(200, { total: comments.length, comments });
    if (path.includes('expand=changelog')) return historyAvailable
      ? response(200, { fields: { description }, changelog: { startAt: 0, total: histories.length, histories } })
      : response(403);
    return issue(description);
  } };

  const original = await handler.check({ context });
  assert.equal(original.legacyWarning, undefined);
  assert.deepEqual(original.results[0].evidence.map(({ link }) => link), ['https://example.com/legacy', 'https://example.com/one']);

  description = 'Acceptance criteria\n- Two\n- One';
  histories.push({ created: '2026-11-02T12:00:00Z', items: [{ fieldId: 'description' }] });
  const reordered = await verifyAction({ issueKey: 'D-1' });
  assert.equal(reordered.status, 'PARTIAL');
  assert.match(reordered.legacyWarning, /positional tags/);
  assert.deepEqual(reordered.criteria.map(({ id, evidence }) => [id, ...evidence.map(({ link }) => link)]), [
    [twoTag, 'https://example.com/two'], [oneTag, 'https://example.com/one'],
  ]);
  assert.match(reordered.howToProve, /exact criterion ID/);

  description = 'Acceptance criteria\n- Two (edited)\n- One';
  historyAvailable = false;
  const edited = await handler.check({ context });
  assert.notEqual(edited.results[0].id, twoTag);
  assert.deepEqual(edited.results[0].evidence, []);
  assert.equal(edited.results[1].id, oneTag);
  assert.deepEqual(edited.results[1].evidence.map(({ link }) => link), ['https://example.com/one']);
});
