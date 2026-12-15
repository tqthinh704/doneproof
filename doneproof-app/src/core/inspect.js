// Turn an evidence link into facts about what it points to. Network access is injected (fetchers),
// so this file stays pure and testable. Strength: 'strong' (merged PR, green CI, done issue),
// 'weak' (open PR, unknown or unavailable link), 'bad' (failed CI, declined PR).
import { classifyEvidence } from './evidence.js';

const clip = (s, n = 400) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
  .replace(/[\uD800-\uDBFF]$/, '');

export async function inspectEvidence(url, fetchers) {
  const ref = classifyEvidence(url);
  if (!ref) return { url, kind: 'invalid', state: 'unverified', strength: 'weak', summary: 'Invalid evidence URL' };
  const base = { url, kind: ref.kind, provider: ref.provider };
  try {
    if (ref.provider === 'github' && ref.kind === 'pr') {
      const p = await fetchers.json(`https://api.github.com/repos/${ref.owner}/${ref.repo}/pulls/${ref.number}`);
      const state = p.merged_at ? 'merged' : p.state;
      return { ...base, state, title: p.title, detail: clip(p.body), strength: state === 'merged' ? 'strong' : state === 'closed' ? 'bad' : 'weak',
        summary: `GitHub PR #${ref.number} "${p.title}" is ${state}${p.changed_files != null ? `, ${p.changed_files} files changed` : ''}` };
    }
    if (ref.provider === 'github' && ref.kind === 'ci') {
      const r = await fetchers.json(`https://api.github.com/repos/${ref.owner}/${ref.repo}/actions/runs/${ref.runId}`);
      const state = r.status === 'completed' ? r.conclusion : r.status;
      const strength = r.status !== 'completed' ? 'weak'
        : state === 'success' ? 'strong' : ['failure', 'timed_out'].includes(state) ? 'bad' : 'weak';
      return { ...base, state, title: r.name, strength,
        summary: `GitHub Actions "${r.name}" run ${ref.runId}: ${state}` };
    }
    if (ref.provider === 'github' && ref.kind === 'commit') {
      const c = await fetchers.json(`https://api.github.com/repos/${ref.owner}/${ref.repo}/commits/${ref.sha}`);
      return { ...base, state: 'exists', title: clip(c.commit?.message, 120), strength: 'weak', summary: `Commit ${ref.sha.slice(0, 7)}: ${clip(c.commit?.message, 120)}` };
    }
    if (ref.provider === 'bitbucket' && ref.kind === 'pr') {
      const p = await fetchers.json(`https://api.bitbucket.org/2.0/repositories/${ref.workspace}/${ref.repo}/pullrequests/${ref.number}`);
      const state = String(p.state || '').toLowerCase();
      return { ...base, state, title: p.title, detail: clip(p.description), strength: state === 'merged' ? 'strong' : ['declined', 'superseded'].includes(state) ? 'bad' : 'weak',
        summary: `Bitbucket PR #${ref.number} "${p.title}" is ${state}` };
    }
    if (ref.provider === 'confluence') {
      const pg = await fetchers.confluencePage(ref.pageId, ref.site);
      return { ...base, state: 'exists', title: pg.title, detail: clip(pg.text), strength: 'weak',
        summary: `Confluence page "${pg.title}" is accessible. Review the content for a recorded result.` };
    }
    if (ref.provider === 'jira') {
      const i = await fetchers.jiraIssue(ref.key, ref.site);
      const done = i.statusCategory === 'done';
      return { ...base, state: i.status, title: i.summary, strength: done ? 'strong' : 'weak', summary: `${ref.key} "${i.summary}" is ${i.status}` };
    }
  } catch (e) {
    const reason = e?.code === 'different_site' ? 'link is outside this Jira site'
      : e?.code === 'self_reference' ? 'this work item cannot serve as its own evidence'
      : [401, 403, 404].includes(e?.status) ? 'link is unavailable or access is restricted'
      : e?.status === 429 ? 'provider rate limit'
      : 'lookup failed or timed out';
    return { ...base, state: 'unreachable', strength: 'weak', summary: `Could not check ${ref.provider} ${ref.kind}: ${reason}` };
  }
  return { ...base, state: 'unverified', strength: 'weak', summary: `Link to ${ref.host || ref.provider} (not checked)` };
}

const VERDICT_STRENGTH = { contradicted: 'bad', proven: 'strong', weak: 'weak' };

export async function inspectResults(results, fetchers, { commentsIncomplete = false } = {}) {
  const links = new Set();
  for (const { evidence } of results) {
    for (const { link } of evidence) links.add(link);
  }
  // Reuse provider facts across criteria and bound network work per Forge invocation.
  const checked = new Map();
  const checkable = [...links].filter((link) => {
    const ref = classifyEvidence(link);
    return ref && (['jira', 'confluence', 'github'].includes(ref.provider)
      || (ref.provider === 'bitbucket' && ref.kind === 'pr'));
  });
  const toCheck = checkable.slice(0, 24);
  const skipped = new Set(checkable.slice(24));
  for (let offset = 0; offset < toCheck.length; offset += 6) {
    await Promise.all(toCheck.slice(offset, offset + 6).map(async (link) => {
      checked.set(link, await inspectEvidence(link, fetchers));
    }));
  }
  for (const link of links) {
    if (!checked.has(link) && !skipped.has(link)) checked.set(link, await inspectEvidence(link, fetchers));
  }
  for (const r of results) {
    r.evidence = r.evidence.map((e) => ({
      ...e,
      ...(checked.get(e.link) ?? {
        state: 'unverified', strength: 'weak', summary: 'Not checked: this issue exceeds the evidence inspection limit',
      }),
    }));
    const strengths = new Set(r.evidence.map((e) => e.strength));
    r.verdict = strengths.has('bad') ? 'contradicted' : strengths.has('strong') && !commentsIncomplete ? 'proven'
      : strengths.has('weak') || strengths.has('strong') || commentsIncomplete ? 'weak' : 'missing';
    r.proven = r.verdict === 'proven';
    const deciding = r.evidence.find((e) => e.strength === VERDICT_STRENGTH[r.verdict]) ?? r.evidence[0];
    const reason = {
      contradicted: strengths.has('strong')
        ? 'Evidence conflicts. Resolve the negative result against the passing or completed item.'
        : 'A linked item reports a failed, timed-out, or unmerged result.',
      proven: 'A linked item reports a passing, merged, or completed result. Check that it covers this criterion.',
      weak: commentsIncomplete ? 'The comment scan is incomplete. More evidence may be available.'
        : 'The linked items lack a conclusive provider result.',
      missing: r.ambiguousId ? 'This tag identifies multiple criteria. Give each criterion distinct text.'
        : `No comment links evidence to ${r.id}.`,
    };
    r.reason = reason[r.verdict];
    r.citation = deciding ? { link: deciding.link, summary: deciding.summary } : null;
  }
  const missing = results.filter((r) => !r.proven).map((r) => r.id);
  return {
    results, missing, inspectionLimited: skipped.size > 0,
    lookupIncomplete: [...checked.values()].some((evidence) => evidence.state === 'unreachable'),
    status: !results.length ? 'NO_CRITERIA' : missing.length ? 'UNPROVEN' : 'PROVEN',
  };
}
