// Suggest acceptance criteria from issue text without using a model or network.
// The wording stays observable and testable while keeping each suggestion tied
// to an action or subject that actually appears in the supplied text.
const ACTIONS = [
  { verb: 'export', pattern: /\bexport(?:s|ed|ing)?\b/i, result: 'the requested file is produced with the requested records' },
  { verb: 'import', pattern: /\bimport(?:s|ed|ing)?\b/i, result: 'the supplied records are available in the destination' },
  { verb: 'add', pattern: /\badd(?:s|ed|ing)?\b/i, result: 'the new item is visible in the relevant view' },
  { verb: 'fix', pattern: /\bfix(?:es|ed|ing)?\b/i, result: 'the reported behavior matches the expected behavior' },
  { verb: 'allow', pattern: /\ballow(?:s|ed|ing)?\b/i, result: 'the permitted action completes successfully' },
  { verb: 'enable', pattern: /\benable(?:s|d|ing)?\b/i, result: 'the enabled capability can be used' },
  { verb: 'support', pattern: /\bsupport(?:s|ed|ing)?\b/i, result: 'the requested input or workflow is handled successfully' },
  { verb: 'prevent', pattern: /\bprevent(?:s|ed|ing)?\b/i, result: 'the disallowed outcome does not occur' },
  { verb: 'show', pattern: /\bshow(?:s|n|ing)?\b/i, result: 'the requested information is visible' },
  { verb: 'display', pattern: /\bdisplay(?:s|ed|ing)?\b/i, result: 'the requested information is visible' },
  { verb: 'create', pattern: /\bcreate(?:s|d|ing)?\b/i, result: 'the new item is available after creation' },
  { verb: 'update', pattern: /\bupdate(?:s|d|ing)?\b/i, result: 'the updated value is visible after saving' },
  { verb: 'remove', pattern: /\bremove(?:s|d|ing)?\b/i, result: 'the item is absent from the relevant view' },
  { verb: 'delete', pattern: /\bdelete(?:s|d|ing)?\b/i, result: 'the item is absent after deletion' },
  { verb: 'send', pattern: /\bsend(?:s|ing)?\b/i, result: 'the intended recipient receives the message' },
  { verb: 'filter', pattern: /\bfilter(?:s|ed|ing)?\b/i, result: 'only matching records are shown' },
  { verb: 'search', pattern: /\bsearch(?:es|ed|ing)?\b/i, result: 'matching results are returned for the query' },
  { verb: 'sort', pattern: /\bsort(?:s|ed|ing)?\b/i, result: 'the results appear in the requested order' },
  { verb: 'download', pattern: /\bdownload(?:s|ed|ing)?\b/i, result: 'the requested file can be downloaded' },
  { verb: 'upload', pattern: /\bupload(?:s|ed|ing)?\b/i, result: 'the supplied file is available after upload' },
  { verb: 'validate', pattern: /\bvalidat(?:e|es|ed|ing)\b/i, result: 'valid input is accepted and invalid input is rejected with feedback' },
  { verb: 'handle', pattern: /\bhandle(?:s|d|ing)?\b/i, result: 'the described condition produces the expected result' },
];

function clean(value) {
  return String(value || '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/[`*_#[\]()>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?]+$/, '');
}

function sourceSentences(summary, description) {
  return `${summary || ''}\n${description || ''}`
    .split(/\r?\n|(?<=[.!?])\s+|(?<=[。！？])/u)
    .map(clean)
    .filter(Boolean);
}

// Preserve complete Unicode characters when shortening a subject for display.
const clipTopic = (text, length) => text.slice(0, length).replace(/[\uD800-\uDBFF]$/, '').trimEnd();

function toCriterion(sentence, action) {
  const match = sentence.match(action.pattern);
  if (!match) return null;

  // Use the phrase around the matched action to keep the criterion specific,
  // while avoiding presenting an unverified feature as already implemented.
  const subject = clean(sentence.slice(match.index + match[0].length)) || clean(sentence.slice(0, match.index)) || 'the requested item';
  const boundedSubject = clipTopic(subject, 100).replace(/^(?:to|for|of|the)\s+/i, '') || 'the requested item';
  const normalizedSubject = boundedSubject.charAt(0).toLowerCase() + boundedSubject.slice(1);
  return `Given ${normalizedSubject}, when the user chooses to ${action.verb}, then ${action.result}.`;
}

/**
 * Draft a Markdown acceptance-criteria block from Jira summary/description text.
 * This is a deterministic heuristic: it proposes verifiable checks, and does
 * not claim that the described behavior already exists.
 */
export function draftCriteriaMarkdown(summary = '', description = '') {
  const sentences = sourceSentences(summary, description);
  const criteria = [];
  const seen = new Set();

  for (const sentence of sentences) {
    for (const action of ACTIONS) {
      const criterion = toCriterion(sentence, action);
      if (!criterion || seen.has(criterion.toLowerCase())) continue;
      seen.add(criterion.toLowerCase());
      criteria.push(criterion);
      if (criteria.length === 5) break;
    }
    if (criteria.length === 5) break;
  }

  const topic = clean(summary) || clipTopic(clean(description), 80) || 'the requested change';
  const safeTopic = clipTopic(topic, 100).replace(/[.!?。！？]+$/, '') || 'the requested change';
  const fallbacks = [
    `Given ${safeTopic}, when the primary workflow is completed with valid input, then the requested result is visible and can be verified.`,
    `Given ${safeTopic}, when required input is missing or invalid, then the workflow provides a clear validation result and does not save incomplete data.`,
    `Given ${safeTopic}, when the workflow is repeated after a successful save, then the saved result remains consistent and no duplicate unintended result appears.`,
  ];
  for (const criterion of fallbacks) {
    if (criteria.length >= 3) break;
    if (!seen.has(criterion.toLowerCase())) criteria.push(criterion);
  }

  return `## Acceptance criteria\n${criteria.slice(0, 5).map((criterion) => `- ${criterion}`).join('\n')}`;
}
