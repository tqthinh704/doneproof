import test from 'node:test';
import assert from 'node:assert/strict';
import { draftCriteriaMarkdown } from '../src/draft.js';

test('drafts a bounded block with testable checks from feature actions', () => {
  const draft = draftCriteriaMarkdown('Export filtered invoices', 'Allow users to export CSV. Prevent an empty export.');
  const bullets = draft.split('\n').filter((line) => line.startsWith('- '));
  assert.match(draft, /^## Acceptance criteria\n/);
  assert.ok(bullets.length >= 3 && bullets.length <= 5);
  assert.match(draft, /when the user chooses to export/i);
  assert.match(draft, /when the user chooses to allow/i);
  assert.match(draft, /then .+\./);
});

test('provides useful, stable suggestions when no action verb is present', () => {
  const draft = draftCriteriaMarkdown('Invoice settings', 'A page for invoice settings.');
  assert.equal(draft, draftCriteriaMarkdown('Invoice settings', 'A page for invoice settings.'));
  assert.equal(draft.split('\n').filter((line) => line.startsWith('- ')).length, 3);
  assert.match(draft, /valid input/);
  assert.match(draft, /invalid/);
});

test('does not emit links or markdown from source text into criteria', () => {
  const draft = draftCriteriaMarkdown('[Export](https://example.com) CSV', 'Export CSV');
  assert.doesNotMatch(draft, /https?:\/\//);
  assert.match(draft, /## Acceptance criteria/);
});
