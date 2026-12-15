// DoneProof evidence: classify what a proof link points to. Pure, offline, no dependencies.
const NUM = /^\d+$/;
const SHA = /^[0-9a-f]{7,64}$/i;
const JIRA_KEY = /^[A-Z][A-Z0-9_]*-\d+$/i;
const REPOSITORY_SEGMENT = /^[a-z0-9_.-]+$/i;
const isRepositorySegment = (value) => REPOSITORY_SEGMENT.test(value || '') && value !== '.' && value !== '..';

function segments(url) {
  return url.pathname.split('/').filter(Boolean).map((s) => {
    try { return decodeURIComponent(s); } catch { return s; }
  });
}

function github(s) {
  const [owner, repo, type, a, b] = s;
  if (!isRepositorySegment(owner) || !isRepositorySegment(repo)) return null;
  if (type === 'pull' && NUM.test(a || '')) return { kind: 'pr', provider: 'github', owner, repo, number: Number(a) };
  if (type === 'commit' && SHA.test(a || '')) return { kind: 'commit', provider: 'github', owner, repo, sha: a.toLowerCase() };
  if (type === 'actions' && a === 'runs' && NUM.test(b || '')) return { kind: 'ci', provider: 'github', owner, repo, runId: Number(b) };
  return null;
}

function bitbucket(s) {
  const [workspace, repo, type, a, b] = s;
  if (!isRepositorySegment(workspace) || !isRepositorySegment(repo)) return null;
  if (type === 'pull-requests' && NUM.test(a || '')) return { kind: 'pr', provider: 'bitbucket', workspace, repo, number: Number(a) };
  if (type === 'pipelines' && a === 'results' && NUM.test(b || '')) return { kind: 'ci', provider: 'bitbucket', workspace, repo, buildNumber: Number(b) };
  return null;
}

function gitlab(s) {
  const i = s.indexOf('-');
  if (i < 2 || s[i + 1] !== 'merge_requests' || !NUM.test(s[i + 2] || '')) return null;
  return { kind: 'pr', provider: 'gitlab', path: s.slice(0, i).join('/'), number: Number(s[i + 2]) };
}

function atlassian(host, s) {
  const site = host.slice(0, -'.atlassian.net'.length);
  if (!site || site.includes('.')) return null;
  if (s[0] === 'wiki' && s[1] === 'spaces' && s[2] && s[3] === 'pages' && NUM.test(s[4] || '')) {
    return { kind: 'doc', provider: 'confluence', site, space: s[2], pageId: s[4] };
  }
  if (s[0] === 'browse' && JIRA_KEY.test(s[1] || '')) {
    return { kind: 'issue', provider: 'jira', site, key: s[1].toUpperCase() };
  }
  return null;
}

export function classifyEvidence(input) {
  if (typeof input !== 'string') return null;
  let url;
  try { url = new URL(input.trim()); } catch { return null; }
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  const bare = host.replace(/^www\./, '');
  const s = segments(url);
  let hit = null;
  if (bare === 'github.com') hit = github(s);
  else if (bare === 'bitbucket.org') hit = bitbucket(s);
  else if (bare === 'gitlab.com') hit = gitlab(s);
  else if (host.endsWith('.atlassian.net')) hit = atlassian(host, s);
  return (!url.port && hit) || { kind: 'link', provider: 'other', host };
}
