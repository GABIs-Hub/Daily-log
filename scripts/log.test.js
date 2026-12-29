import assert from 'node:assert/strict';
import test from 'node:test';
import { findMissingDates, mergeEntries, renderReadme, toEntry } from './log.js';

const NOW = new Date('2026-03-01T04:00:00Z');
const collection = (commitContributionsByRepository, restrictedContributionsCount = 0) => ({
  commitContributionsByRepository,
  restrictedContributionsCount,
});
const commits = (nameWithOwner, totalCount, isPrivate = false) => ({
  repository: { nameWithOwner, isPrivate },
  contributions: { totalCount },
});

test('finds completed days without an entry, across a month boundary', () => {
  assert.deepEqual(findMissingDates([{ date: '2026-02-27' }], NOW, 3), ['2026-02-26', '2026-02-28']);
});

test('a second run on the same day has nothing to add', () => {
  assert.deepEqual(findMissingDates([{ date: '2026-02-28' }], NOW, 1), []);
});

test('an idle day still produces an entry', () => {
  const entry = toEntry('2026-02-28', collection([]), 'me/log');
  assert.deepEqual(entry, { date: '2026-02-28', repositories: [], privateContributions: 0 });
  assert.match(renderReadme([entry], 30), /28 Feb 2026 \| No commits/);
});

test('counts private work without naming it, and skips the log itself', () => {
  const entry = toEntry(
    '2026-02-28',
    collection([commits('me/secret', 5, true), commits('me/log', 1), commits('me/app', 2)], 5),
    'me/log',
  );
  assert.deepEqual(entry.repositories, [{ name: 'me/app', commits: 2 }]);
  const readme = renderReadme([entry], 30);
  assert.match(readme, /\[app\]\(https:\/\/github\.com\/me\/app\) \(2 commits\), 5 private contributions/);
  assert.doesNotMatch(readme, /secret/);
});

test('keeps entries newest first', () => {
  const merged = mergeEntries([{ date: '2026-02-26' }], [{ date: '2026-02-28' }, { date: '2026-02-27' }]);
  assert.deepEqual(merged.map((entry) => entry.date), ['2026-02-28', '2026-02-27', '2026-02-26']);
});
