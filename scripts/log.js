const DAY_MS = 86_400_000;

export const toDateKey = (date) => date.toISOString().slice(0, 10);

/** Completed UTC days without an entry, oldest first, looking back at most `maxDays`. */
export function findMissingDates(entries, now, maxDays) {
  const logged = new Set(entries.map((entry) => entry.date));
  const missing = [];
  for (let daysAgo = maxDays; daysAgo >= 1; daysAgo--) {
    const date = toDateKey(new Date(now.getTime() - daysAgo * DAY_MS));
    if (!logged.has(date)) missing.push(date);
  }
  return missing;
}

/** Names public repositories only. Private work is kept as a count, so a private project name can never reach this public log. */
export function toEntry(date, collection, logRepository) {
  const repositories = collection.commitContributionsByRepository
    .filter(({ repository }) => !repository.isPrivate && repository.nameWithOwner !== logRepository)
    .map(({ repository, contributions }) => ({
      name: repository.nameWithOwner,
      commits: contributions.totalCount,
    }))
    .sort((a, b) => b.commits - a.commits || a.name.localeCompare(b.name));
  return { date, repositories, privateContributions: collection.restrictedContributionsCount };
}

export function mergeEntries(entries, additions) {
  return [...entries, ...additions].sort((a, b) => b.date.localeCompare(a.date));
}

const formatDate = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

const pluralize = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

function formatWork({ repositories, privateContributions }) {
  const work = repositories.map(
    ({ name, commits }) =>
      `[${name.split('/')[1]}](https://github.com/${name}) (${pluralize(commits, 'commit')})`,
  );
  if (privateContributions > 0) work.push(pluralize(privateContributions, 'private contribution'));
  return work.join(', ') || 'No commits';
}

export function renderReadme(entries, visibleDays) {
  const rows = entries
    .slice(0, visibleDays)
    .map((entry) => `| ${formatDate(entry.date)} | ${formatWork(entry)} |`)
    .join('\n');

  return `# Daily log

A GitHub Action writes one entry here every day, including days when I don't push any code. Each entry covers the day before: commits to my public repositories, plus a count of contributions to private ones. The log's own commits are left out.

| Day (UTC) | Work |
| :--- | :--- |
${rows}

This table shows the last ${visibleDays} days. The full history is in [data/log.json](data/log.json).

For projects, see [my profile](https://github.com/GABIs-Hub).
`;
}
