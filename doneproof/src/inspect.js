// Turn an evidence link into facts about what it points to. Network access is injected (fetchers),
// so this file stays pure and testable. Strength: 'strong' (merged PR, green CI, existing doc/done issue),
// 'weak' (open PR, unknown link), 'bad' (failed CI, declined PR, 404).
import { classifyEvidence } from './evidence.js';

const clip = (s, n = 400) => (s || '').replace(/\s+/g, ' ').trim().slice(0, n);

export async function inspectEvidence(url, fetchers) {
  const ref = classifyEvidence(url);
  if (!ref) return { url, kind: 'invalid', strength: 'bad', summary: 'Not a valid link' };
  const base = { url, kind: ref.kind, provider: ref.provider };
  try {
    if (ref.provider === 'github' && ref.kind === 'pr') {
      const p = await fetchers.json(`https://api.github.com/repos/${ref.owner}/${ref.repo}/pulls/${ref.number}`);
      const state = p.merged_at ? 'merged' : p.state;
      return { ...base, state, title: p.title, detail: clip(p.body), strength: state === 'merged' ? 'strong' : state === 'open' ? 'weak' : 'bad',
        summary: `GitHub PR #${ref.number} "${p.title}" is ${state}${p.changed_files != null ? `, ${p.changed_files} files changed` : ''}` };
    }
    if (ref.provider === 'github' && ref.kind === 'ci') {
      const r = await fetchers.json(`https://api.github.com/repos/${ref.owner}/${ref.repo}/actions/runs/${ref.runId}`);
      const state = r.status === 'completed' ? r.conclusion : r.status;
      return { ...base, state, title: r.name, strength: state === 'success' ? 'strong' : r.status === 'completed' ? 'bad' : 'weak',
        summary: `GitHub Actions "${r.name}" run ${ref.runId}: ${state}` };
    }
    if (ref.provider === 'github' && ref.kind === 'commit') {
      const c = await fetchers.json(`https://api.github.com/repos/${ref.owner}/${ref.repo}/commits/${ref.sha}`);
      return { ...base, state: 'exists', title: clip(c.commit?.message, 120), strength: 'weak', summary: `Commit ${ref.sha.slice(0, 7)}: ${clip(c.commit?.message, 120)}` };
    }
    if (ref.provider === 'bitbucket' && ref.kind === 'pr') {
      const p = await fetchers.json(`https://api.bitbucket.org/2.0/repositories/${ref.workspace}/${ref.repo}/pullrequests/${ref.number}`);
      const state = String(p.state || '').toLowerCase();
      return { ...base, state, title: p.title, detail: clip(p.description), strength: state === 'merged' ? 'strong' : state === 'open' ? 'weak' : 'bad',
        summary: `Bitbucket PR #${ref.number} "${p.title}" is ${state}` };
    }
    if (ref.provider === 'confluence') {
      const pg = await fetchers.confluencePage(ref.pageId);
      return { ...base, state: 'exists', title: pg.title, detail: clip(pg.text), strength: 'strong', summary: `Confluence page "${pg.title}"` };
    }
    if (ref.provider === 'jira') {
      const i = await fetchers.jiraIssue(ref.key);
      const done = i.statusCategory === 'done';
      return { ...base, state: i.status, title: i.summary, strength: done ? 'strong' : 'weak', summary: `${ref.key} "${i.summary}" is ${i.status}` };
    }
  } catch (e) {
    return { ...base, state: 'unreachable', strength: 'bad', summary: `Could not open ${ref.provider} ${ref.kind}: ${clip(e.message, 80)}` };
  }
  return { ...base, state: 'unverified', strength: 'weak', summary: `Link to ${ref.host || ref.provider} (not checked)` };
}

const RANK = { strong: 2, weak: 1, bad: 0 };
export async function inspectResults(results, fetchers) {
  for (const r of results) {
    r.evidence = await Promise.all(r.evidence.map(async (e) => ({ ...e, ...(await inspectEvidence(e.link, fetchers)) })));
    const best = Math.max(-1, ...r.evidence.map((e) => RANK[e.strength]));
    r.verdict = best === 2 ? 'proven' : best === 1 ? 'weak' : r.evidence.length ? 'contradicted' : 'missing';
    r.proven = r.verdict === 'proven';
  }
  const missing = results.filter((r) => !r.proven).map((r) => r.id);
  return { results, missing, status: !results.length ? 'NO_CRITERIA' : missing.length ? 'UNPROVEN' : 'PROVEN' };
}
