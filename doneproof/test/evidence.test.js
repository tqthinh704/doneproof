import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyEvidence } from '../src/evidence.js';

const SHA = 'ABCDEF1234567890abcdef1234567890ABCDEF12';

test('github pull request', () => {
  assert.deepEqual(classifyEvidence('https://github.com/acme/widgets/pull/42'),
    { kind: 'pr', provider: 'github', owner: 'acme', repo: 'widgets', number: 42 });
});
test('github commit with lowercase sha', () => {
  assert.deepEqual(classifyEvidence(`https://github.com/acme/widgets/commit/${SHA}`),
    { kind: 'commit', provider: 'github', owner: 'acme', repo: 'widgets', sha: SHA.toLowerCase() });
});
test('github actions run', () => {
  assert.deepEqual(classifyEvidence('https://github.com/acme/widgets/actions/runs/987654321'),
    { kind: 'ci', provider: 'github', owner: 'acme', repo: 'widgets', runId: 987654321 });
});
test('bitbucket pull request', () => {
  assert.deepEqual(classifyEvidence('https://bitbucket.org/team/app/pull-requests/7'),
    { kind: 'pr', provider: 'bitbucket', workspace: 'team', repo: 'app', number: 7 });
});
test('bitbucket pipeline', () => {
  assert.deepEqual(classifyEvidence('https://bitbucket.org/team/app/pipelines/results/153'),
    { kind: 'ci', provider: 'bitbucket', workspace: 'team', repo: 'app', buildNumber: 153 });
});
test('gitlab merge request with nested groups', () => {
  assert.deepEqual(classifyEvidence('https://gitlab.com/group/sub/project/-/merge_requests/9'),
    { kind: 'pr', provider: 'gitlab', path: 'group/sub/project', number: 9 });
});
test('confluence page', () => {
  assert.deepEqual(classifyEvidence('https://acme.atlassian.net/wiki/spaces/ENG/pages/123456/Design+Doc'),
    { kind: 'doc', provider: 'confluence', site: 'acme', space: 'ENG', pageId: '123456' });
});
test('jira issue', () => {
  assert.deepEqual(classifyEvidence('https://acme.atlassian.net/browse/PROJ-123'),
    { kind: 'issue', provider: 'jira', site: 'acme', key: 'PROJ-123' });
});
test('other http(s) url', () => {
  assert.deepEqual(classifyEvidence('https://ci.example.com/run/1'),
    { kind: 'link', provider: 'other', host: 'ci.example.com' });
  assert.deepEqual(classifyEvidence('http://example.org'),
    { kind: 'link', provider: 'other', host: 'example.org' });
});
test('trailing slash is accepted', () => {
  assert.equal(classifyEvidence('https://github.com/acme/widgets/pull/42/').number, 42);
  assert.equal(classifyEvidence('https://bitbucket.org/team/app/pull-requests/7/').kind, 'pr');
});
test('query string and fragment are ignored', () => {
  assert.deepEqual(classifyEvidence('https://github.com/acme/widgets/pull/42?diff=split#issuecomment-1'),
    { kind: 'pr', provider: 'github', owner: 'acme', repo: 'widgets', number: 42 });
});
test('uppercase host is normalised', () => {
  assert.deepEqual(classifyEvidence('https://GitHub.COM/acme/widgets/pull/42'),
    { kind: 'pr', provider: 'github', owner: 'acme', repo: 'widgets', number: 42 });
  assert.equal(classifyEvidence('https://EXAMPLE.com/x').host, 'example.com');
});
test('/pull/12/files suffix still a pr', () => {
  assert.deepEqual(classifyEvidence('https://github.com/acme/widgets/pull/12/files'),
    { kind: 'pr', provider: 'github', owner: 'acme', repo: 'widgets', number: 12 });
});
test('known host but unrecognised path falls back to link', () => {
  assert.deepEqual(classifyEvidence('https://github.com/acme/widgets/issues/3'),
    { kind: 'link', provider: 'other', host: 'github.com' });
});
test('javascript: url is null', () => {
  assert.equal(classifyEvidence('javascript:alert(1)'), null);
});
test('non-http schemes are null', () => {
  assert.equal(classifyEvidence('ftp://github.com/acme/widgets/pull/1'), null);
});
test('not a url is null', () => {
  assert.equal(classifyEvidence('not a url'), null);
  assert.equal(classifyEvidence(undefined), null);
});
