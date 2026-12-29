import { readFile, writeFile } from 'node:fs/promises';
import { findMissingDates, mergeEntries, renderReadme, toEntry } from './log.js';

const LOG_FILE = new URL('../data/log.json', import.meta.url);
const README_FILE = new URL('../README.md', import.meta.url);
const MAX_BACKFILL_DAYS = 14;
const VISIBLE_DAYS = 30;

const QUERY = `
  query ($login: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      contributionsCollection(from: $from, to: $to) {
        restrictedContributionsCount
        commitContributionsByRepository(maxRepositories: 100) {
          repository { nameWithOwner isPrivate }
          contributions { totalCount }
        }
      }
    }
  }`;

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

async function fetchContributions(login, date, token) {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: QUERY,
      variables: { login, from: `${date}T00:00:00Z`, to: `${date}T23:59:59Z` },
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`GitHub API returned ${response.status}`);

  const { data, errors } = await response.json();
  if (errors?.length) throw new Error(`GitHub API: ${errors.map((e) => e.message).join('; ')}`);
  if (!data?.user) throw new Error(`GitHub user not found: ${login}`);
  return data.user.contributionsCollection;
}

const token = requireEnv('GITHUB_TOKEN');
const repository = requireEnv('GITHUB_REPOSITORY');
const login = repository.split('/')[0];

const entries = JSON.parse(await readFile(LOG_FILE, 'utf8'));
const missingDates = findMissingDates(entries, new Date(), MAX_BACKFILL_DAYS);

const additions = [];
for (const date of missingDates) {
  additions.push(toEntry(date, await fetchContributions(login, date, token), repository));
}

const updated = mergeEntries(entries, additions);
await writeFile(LOG_FILE, `${JSON.stringify(updated, null, 2)}\n`);
await writeFile(README_FILE, renderReadme(updated, VISIBLE_DAYS));
console.log(`Added ${additions.length} entries: ${missingDates.join(', ') || 'already up to date'}`);
