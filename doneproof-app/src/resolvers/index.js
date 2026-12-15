import Resolver from '@forge/resolver';
import api, { route, fetch } from '@forge/api';
import { createHash } from 'node:crypto';
import { hasLegacyTag, matchEvidence, parseCriteria } from '../core/core.js';
import { adfToText } from '../core/adf.js';
import { inspectResults } from '../core/inspect.js';
import { draftCriteriaMarkdown } from '../core/draft.js';

const ACCEPT_JSON = { Accept: 'application/json' };
const JIRA_KEY = /^[A-Z][A-Z0-9_]*-\d+$/;
const MAX_COMMENT_PAGES = 5;
const MAX_PANEL_CRITERIA = 100;
const MAX_PANEL_EVIDENCE = 12;
const normalizeKey = (key) => typeof key === 'string' ? key.trim().toUpperCase() : '';
const invalidIssue = () => ({ status: 'invalid', message: 'Provide a Jira issue key like DEMO-1.' });
const draftVersion = (key, draft) => createHash('sha256').update(`${key}\n${draft}`).digest('hex');

async function jira(path, operation = 'read', options = {}) {
  // Rovo and the panel both run under the requesting user's Jira permissions.
  const res = await api.asUser().requestJira(path, { headers: ACCEPT_JSON, ...options });
  if (!res.ok) throw Object.assign(new Error('Jira request failed'), { status: res.status, operation });
  if (operation !== 'update') return res.json();
}

function failure(error) {
  const updating = error?.operation === 'update';
  let message = 'Jira could not complete the request. Try again in a moment.';
  if (error?.name === 'NEEDS_AUTHENTICATION_ERR' || error?.status === 401) {
    message = 'Authorize DoneProof from the Jira issue panel, then try again.';
  } else if (error?.status === 403) {
    message = updating ? 'You need permission to edit this Jira issue.' : 'You need permission to read this Jira issue and its comments.';
  } else if (error?.status === 404) {
    message = 'Jira could not find the issue or you do not have access. Check the key and your permissions.';
  } else if (updating && [400, 413, 422].includes(error?.status)) {
    message = 'Jira rejected the updated description. Check that the description can be edited and has room for the suggestions.';
  } else if (error?.status === 429) {
    message = 'Jira is rate limiting requests. Try again in a moment.';
  }
  return { status: 'error', message };
}

async function runForPanel(operation) {
  try {
    return await operation();
  } catch (error) {
    // Forge uses this exception to prompt for consent in UI Kit.
    if (error?.name === 'NEEDS_AUTHENTICATION_ERR') throw error;
    return failure(error);
  }
}

function fetchers(issueKey) {
  let localHost;
  async function requireLocalSite(site) {
    // Jira issue keys and Confluence page IDs can collide across sites.
    localHost ??= jira(route`/rest/api/3/serverInfo`).then(({ baseUrl }) => new URL(baseUrl).hostname);
    if (await localHost !== `${site}.atlassian.net`) {
      throw Object.assign(new Error('Evidence is on another Atlassian site'), { code: 'different_site' });
    }
  }
  return {
    json: async (url) => {
      const res = await fetch(url, {
        headers: { ...ACCEPT_JSON, 'User-Agent': 'DoneProof-Forge' },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) {
        const limited = res.status === 403 && res.headers?.get('x-ratelimit-remaining') === '0';
        throw Object.assign(new Error('Provider request failed'), { status: limited ? 429 : res.status });
      }
      return res.json();
    },
    confluencePage: async (id, site) => {
      await requireLocalSite(site);
      const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${id}?body-format=storage`, { headers: ACCEPT_JSON });
      if (!res.ok) throw Object.assign(new Error('Confluence request failed'), { status: res.status });
      const p = await res.json();
      return { title: p.title, text: (p.body?.storage?.value || '').replace(/<[^>]+>/g, ' ') };
    },
    jiraIssue: async (key, site) => {
      await requireLocalSite(site);
      if (key === issueKey) throw Object.assign(new Error('Circular evidence'), { code: 'self_reference' });
      const i = await jira(route`/rest/api/3/issue/${key}?fields=summary,status`);
      return { summary: i.fields.summary, status: i.fields.status.name, statusCategory: i.fields.status.statusCategory.key };
    },
  };
}

async function lastDescriptionEdit(key, description) {
  try {
    const { fields, changelog } = await jira(route`/rest/api/3/issue/${key}?fields=description&expand=changelog`);
    const { startAt, total, histories } = changelog ?? {};
    // Read the description and its history together. An incomplete history or a
    // concurrent description edit makes the old position unsafe to resolve.
    if (adfToText(fields.description) !== description || startAt !== 0
        || !Array.isArray(histories) || histories.length !== total) return NaN;
    let latest = -Infinity;
    for (const { created, items } of histories) {
      if (!Array.isArray(items)) return NaN;
      if (items.some(({ fieldId, field }) => fieldId === 'description' || field?.toLowerCase() === 'description')) {
        latest = Math.max(latest, Date.parse(created));
      }
    }
    return latest;
  } catch {
    return NaN;
  }
}

async function checkIssue(issueKey) {
  const key = normalizeKey(issueKey);
  if (!JIRA_KEY.test(key)) return invalidIssue();
  const { fields } = await jira(route`/rest/api/3/issue/${key}?fields=description,summary`);
  const description = adfToText(fields.description);
  const criteria = parseCriteria(description);
  const base = { key, summary: fields.summary, total: criteria.length };

  // No comments can provide evidence until there is a criterion to reference.
  if (!criteria.length) {
    const draft = draftCriteriaMarkdown(fields.summary, description);
    return { ...base, status: 'NO_CRITERIA', results: [], missing: [], draft, draftVersion: draftVersion(key, draft) };
  }

  const comments = [];
  let commentWarning;
  let startAt = 0;
  for (let pageNumber = 0; pageNumber < MAX_COMMENT_PAGES; pageNumber++) {
    try {
      const page = await jira(route`/rest/api/3/issue/${key}/comment?startAt=${startAt}&maxResults=100`);
      if (!Array.isArray(page.comments) || !Number.isInteger(page.total)) throw new Error('Invalid comment page');
      for (const c of page.comments) {
        comments.push({ author: c.author?.displayName, body: adfToText(c.body), created: c.created });
      }
      startAt += page.comments.length;
      if (startAt >= page.total) break;
      if (!page.comments.length || pageNumber === MAX_COMMENT_PAGES - 1) {
        commentWarning = 'Only part of the Jira comment history was scanned.';
        break;
      }
    } catch (error) {
      if (error?.name === 'NEEDS_AUTHENTICATION_ERR') throw error;
      commentWarning = `Jira comments could not be fully read. ${failure(error).message}`;
      break;
    }
  }
  const legacyComments = comments.filter(({ body }) => hasLegacyTag(body));
  let legacyWarning;
  if (legacyComments.length) {
    const lastEdit = await lastDescriptionEdit(key, description);
    for (const comment of legacyComments) {
      comment.allowLegacy = Date.parse(comment.created) > lastEdit;
    }
    if (legacyComments.some(({ allowLegacy }) => !allowLegacy)) {
      legacyWarning = 'Some positional tags could not be verified against the current description. Reattach the evidence using the current criterion tags.';
    }
  }
  const selected = matchEvidence(criteria, comments).slice(0, MAX_PANEL_CRITERIA);
  const review = await inspectResults(selected, fetchers(key), {
    commentsIncomplete: Boolean(commentWarning),
  });
  const omittedCriteria = criteria.length - selected.length;
  for (const row of review.results) {
    // Put the deciding evidence first, and keep conflicting provider results visible.
    const cited = row.citation?.link;
    row.evidence.sort((a, b) => priority(b, cited) - priority(a, cited));
    row.omittedEvidence = Math.max(0, row.evidence.length - MAX_PANEL_EVIDENCE);
    row.evidence = row.evidence.slice(0, MAX_PANEL_EVIDENCE);
  }
  const partial = commentWarning || legacyWarning || omittedCriteria || review.inspectionLimited || review.lookupIncomplete
    || review.results.some((row) => row.omittedEvidence || row.ambiguousId);
  return {
    ...base, ...review, status: partial ? 'PARTIAL' : review.status,
    commentWarning, legacyWarning, omittedCriteria,
  };
}

function priority(evidence, cited) {
  if (evidence.link === cited) return 3;
  return evidence.strength === 'bad' || evidence.strength === 'strong' ? 2 : 1;
}

function markdownToAdf(markdown) {
  const [heading, ...lines] = markdown.split(/\r?\n/);
  return [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: heading.replace(/^##\s*/, '') }] },
    {
      type: 'bulletList',
      content: lines.filter((line) => line.startsWith('- ')).map((line) => ({
        type: 'listItem',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: line.slice(2) }] }],
      })),
    },
  ];
}

function asAdfDocument(description) {
  if (description?.type === 'doc' && Array.isArray(description.content)) {
    return { ...description, content: [...description.content] };
  }
  const text = adfToText(description);
  return {
    type: 'doc',
    version: 1,
    content: text ? text.split(/\r?\n/).map((line) => ({
      type: 'paragraph',
      ...(line ? { content: [{ type: 'text', text: line }] } : {}),
    })) : [],
  };
}

// Fetch and check the live description immediately before updating it. This
// protects existing criteria even when a caller's panel data is stale.
async function insertSuggestedCriteria(issueKey, version) {
  const key = normalizeKey(issueKey);
  if (!JIRA_KEY.test(key)) return invalidIssue();

  const path = route`/rest/api/3/issue/${key}?fields=description,summary`;
  const issue = await jira(path);
  const existingText = adfToText(issue.fields.description);
  if (parseCriteria(existingText).length) {
    return { status: 'already_has_criteria', message: 'This issue already has acceptance criteria. No changes were made.' };
  }

  const markdown = draftCriteriaMarkdown(issue.fields.summary, existingText);
  if (version !== draftVersion(key, markdown)) {
    return { status: 'draft_changed', message: 'The suggested criteria changed. Re-check the issue and review the new draft before inserting.' };
  }
  const description = asAdfDocument(issue.fields.description);
  description.content.push(...markdownToAdf(markdown));

  await jira(route`/rest/api/3/issue/${key}`, 'update', {
    method: 'PUT',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { description } }),
  });
  return { status: 'inserted', message: 'Suggested acceptance criteria were added to the issue description.', criteria: parseCriteria(markdown).length };
}

const resolver = new Resolver();
resolver.define('check', ({ context }) => runForPanel(() => checkIssue(context?.extension?.issue?.key)));
resolver.define('insertCriteria', ({ context, payload }) => runForPanel(() => insertSuggestedCriteria(context?.extension?.issue?.key, payload?.draftVersion)));
export const handler = resolver.getDefinitions();

// Rovo action: returns criteria, verdicts and what each evidence link actually contains,
// so the agent can judge whether the evidence matches the criterion's meaning.
export async function verifyAction(payload) {
  try {
    const r = await checkIssue(payload?.issueKey || payload?.context?.jira?.issueKey);
    if (!r.results) return r;

    // Keep long issues usable in chat. Report every omission so the agent
    // can refer the reviewer to the complete criteria text in the panel.
    const criteria = [];
    let budget = 12000;
    for (const criterion of r.results) {
      const evidence = criterion.evidence.slice(0, 4).map((e) => ({
        link: e.link, by: shorten(e.author, 120), strength: e.strength, state: e.state, kind: e.kind,
        facts: shorten(e.summary, 300), content: shorten(e.detail || e.title, 400),
      }));
      const row = {
        id: criterion.id, ambiguousId: criterion.ambiguousId, text: shorten(criterion.text, 1200),
        textTruncated: criterion.text.length > 1200, verdict: criterion.verdict, reason: criterion.reason,
        evidence, omittedEvidence: criterion.omittedEvidence + criterion.evidence.length - evidence.length,
      };
      budget -= JSON.stringify(row).length;
      if (budget < 0) break;
      criteria.push(row);
    }
    return {
      issue: `${r.key}: ${shorten(r.summary, 250)}`, issueKey: r.key,
      status: r.status, criteria, total: r.total, commentWarning: r.commentWarning, legacyWarning: r.legacyWarning,
      inspectionLimited: r.inspectionLimited, lookupIncomplete: r.lookupIncomplete,
      omittedCriteria: r.total - criteria.length,
      draft: r.draft, draftVersion: r.draftVersion,
      howToProve: 'Copy the exact criterion ID and put it before the evidence URL on the same line in a Jira comment.',
    };
  } catch (error) {
    return failure(error);
  }
}

function shorten(input, limit) {
  const value = String(input ?? '');
  if (value.length <= limit) return value;
  return `${value.slice(0, limit - 1).replace(/[\uD800-\uDBFF]$/, '')}…`;
}

// Rovo action. The agent prompt requires explicit user confirmation before it
// calls this update action; this backend independently refuses to overwrite
// any acceptance criteria found in the current issue description.
export async function insertCriteriaAction(payload) {
  try {
    return await insertSuggestedCriteria(payload?.issueKey || payload?.context?.jira?.issueKey, payload?.draftVersion);
  } catch (error) {
    return failure(error);
  }
}
