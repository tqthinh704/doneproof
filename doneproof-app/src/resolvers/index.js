import Resolver from '@forge/resolver';
import api, { route, fetch } from '@forge/api';
import { evaluate, parseCriteria } from '../core/core.js';
import { adfToText } from '../core/adf.js';
import { inspectResults } from '../core/inspect.js';
import { draftCriteriaMarkdown } from '../core/draft.js';

async function jira(asUser, path) {
  const res = await (asUser ? api.asUser() : api.asApp()).requestJira(path, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Jira ${res.status}`);
  return res.json();
}

function fetchers(asUser) {
  return {
    json: async (url) => {
      const res = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'DoneProof-Forge' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
    confluencePage: async (id) => {
      const res = await (asUser ? api.asUser() : api.asApp()).requestConfluence(route`/wiki/api/v2/pages/${id}?body-format=storage`, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`Confluence ${res.status}`);
      const p = await res.json();
      return { title: p.title, text: (p.body?.storage?.value || '').replace(/<[^>]+>/g, ' ') };
    },
    jiraIssue: async (key) => {
      const i = await jira(asUser, route`/rest/api/3/issue/${key}?fields=summary,status`);
      return { summary: i.fields.summary, status: i.fields.status.name, statusCategory: i.fields.status.statusCategory.key };
    },
  };
}

export async function checkIssue(issueKey, asUser = true) {
  const issue = await jira(asUser, route`/rest/api/3/issue/${issueKey}?fields=description,summary`);
  const comments = [];
  for (let startAt = 0; ; ) {
    const page = await jira(asUser, route`/rest/api/3/issue/${issueKey}/comment?startAt=${startAt}&maxResults=100`);
    for (const c of page.comments) comments.push({ author: c.author?.displayName, body: adfToText(c.body) });
    startAt += page.comments.length;
    if (!page.comments.length || startAt >= page.total) break;
  }
  const base = evaluate(adfToText(issue.fields.description), comments);
  const checked = await inspectResults(base.results, fetchers(asUser));
  return { key: issueKey, summary: issue.fields.summary, total: base.total, ...checked };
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
  if (description?.type === 'doc' && Array.isArray(description.content)) return description;
  const text = adfToText(description);
  return {
    type: 'doc',
    version: 1,
    content: text ? [{ type: 'paragraph', content: [{ type: 'text', text }] }] : [],
  };
}

// Fetch and check the live description immediately before updating it. This
// protects existing criteria even when a caller's panel data is stale.
export async function insertSuggestedCriteria(issueKey) {
  const key = String(issueKey || '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]+-\d+$/.test(key)) return { status: 'invalid', message: 'Provide a Jira issue key like DEMO-1.' };

  const path = route`/rest/api/3/issue/${key}?fields=description,summary`;
  const issue = await jira(true, path);
  const existingText = adfToText(issue.fields.description);
  if (parseCriteria(existingText).length) {
    return { status: 'already_has_criteria', message: 'This issue already has acceptance criteria. No changes were made.' };
  }

  const markdown = draftCriteriaMarkdown(issue.fields.summary, existingText);
  const description = asAdfDocument(issue.fields.description);
  description.content.push(...markdownToAdf(markdown));

  const response = await api.asUser().requestJira(route`/rest/api/3/issue/${key}`, {
    method: 'PUT',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { description } }),
  });
  if (!response.ok) throw new Error(`Could not update Jira issue (${response.status})`);
  return { status: 'inserted', message: 'Suggested acceptance criteria were added to the issue description.', criteria: parseCriteria(markdown).length };
}

const resolver = new Resolver();
resolver.define('check', ({ context }) => checkIssue(context.extension.issue.key));
resolver.define('insertCriteria', ({ context }) => insertSuggestedCriteria(context.extension.issue.key));
export const handler = resolver.getDefinitions();

// Rovo action: returns criteria, verdicts and what each evidence link actually contains,
// so the agent can judge whether the evidence matches the criterion's meaning.
export async function verifyAction(payload) {
  const key = String(payload?.issueKey || payload?.context?.jira?.issueKey || '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]+-\d+$/.test(key)) return { error: 'Provide a Jira issue key like DEMO-1.' };
  const r = await checkIssue(key, false);
  return {
    issue: `${r.key}: ${r.summary}`,
    status: r.status,
    criteria: r.results.map((c) => ({
      id: `AC-${c.id}`, text: c.text, verdict: c.verdict,
      evidence: c.evidence.map((e) => ({ link: e.link, by: e.author, strength: e.strength, facts: e.summary, content: e.detail || e.title || '' })),
    })),
    howToProve: 'Comment on the issue: "AC-n <link to merged PR, passing CI run, test plan page or done issue>".',
  };
}

// Rovo action. The agent prompt requires explicit user confirmation before it
// calls this update action; this backend independently refuses to overwrite
// any acceptance criteria found in the current issue description.
export async function insertCriteriaAction(payload) {
  const key = String(payload?.issueKey || payload?.context?.jira?.issueKey || '').trim().toUpperCase();
  return insertSuggestedCriteria(key);
}
