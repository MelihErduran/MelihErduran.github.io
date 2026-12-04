// GitHub's contribution calendar, fetched once at build time, with the public
// repositories behind each day for the chart's hover box.

export type ContributionLevel =
  | 'NONE'
  | 'FIRST_QUARTILE'
  | 'SECOND_QUARTILE'
  | 'THIRD_QUARTILE'
  | 'FOURTH_QUARTILE';

export interface RepoCount {
  name: string;
  count: number;
}

export interface ContributionDay {
  date: string; // YYYY-MM-DD
  weekday: number; // 0 is Sunday
  contributionCount: number;
  contributionLevel: ContributionLevel;
  repos: RepoCount[]; // public repositories only; the rest of the count is private
}

export interface ContributionCalendar {
  totalContributions: number;
  weeks: { contributionDays: ContributionDay[] }[];
}

const DAY_MS = 86_400_000;

const LEVELS = new Set<string>([
  'NONE',
  'FIRST_QUARTILE',
  'SECOND_QUARTILE',
  'THIRD_QUARTILE',
  'FOURTH_QUARTILE',
]);

const CALENDAR_QUERY = `
  query ($login: String!) {
    user(login: $login) {
      contributionsCollection {
        startedAt
        endedAt
        restrictedContributionsCount
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays { date weekday contributionCount contributionLevel }
          }
        }
      }
    }
  }
`;

// What the contributions went into. Asked for in windows of at most 92 days,
// so no repository can have more than one page (100) of commit days.
const WINDOW_DAYS = 92;
const ITEMS = 'repository { nameWithOwner isPrivate } contributions(first: 100) { nodes { occurredAt } }';
const BREAKDOWN = `
  commitContributionsByRepository(maxRepositories: 100) {
    repository { nameWithOwner isPrivate }
    contributions(first: 100) { nodes { occurredAt commitCount } }
  }
  issueContributionsByRepository(maxRepositories: 100) { ${ITEMS} }
  pullRequestContributionsByRepository(maxRepositories: 100) { ${ITEMS} }
  pullRequestReviewContributionsByRepository(maxRepositories: 100) { ${ITEMS} }
  repositoryContributions(first: 100) { nodes { occurredAt repository { nameWithOwner isPrivate } } }
`;

interface Repository {
  nameWithOwner: string;
  isPrivate: boolean;
}

interface Breakdown {
  commitContributionsByRepository: {
    repository: Repository;
    contributions: { nodes: { occurredAt: string; commitCount: number }[] };
  }[];
  issueContributionsByRepository: ItemsByRepository[];
  pullRequestContributionsByRepository: ItemsByRepository[];
  pullRequestReviewContributionsByRepository: ItemsByRepository[];
  repositoryContributions: { nodes: { occurredAt: string; repository: Repository }[] };
}

interface ItemsByRepository {
  repository: Repository;
  contributions: { nodes: { occurredAt: string }[] };
}

// Every failure throws, and a throw fails the build. Pages then keeps serving
// the last good deploy, so the site never shows an empty chart.
export async function getCalendar(login: string): Promise<ContributionCalendar> {
  const token = import.meta.env.GH_CONTRIB_TOKEN;
  if (!token) {
    throw new Error(
      'GH_CONTRIB_TOKEN is not set. Locally, put the output of `gh auth token` in .env; in Actions, set it in the build step\'s env.',
    );
  }

  const data = await graphql(token, CALENDAR_QUERY, { login });
  const collection = data?.user?.contributionsCollection;
  const calendar: ContributionCalendar | undefined = collection?.contributionCalendar;
  const days = calendar?.weeks.flatMap((week) => week.contributionDays) ?? [];
  if (!calendar || days.length === 0) {
    throw new Error(`GitHub returned no contribution calendar for ${login}.`);
  }

  // A level we have no gray for would draw an unfilled square.
  const odd = days.find((day) => !LEVELS.has(day.contributionLevel));
  if (odd) {
    throw new Error(`Unknown contributionLevel ${odd.contributionLevel} on ${odd.date}.`);
  }

  const repos = await getPublicRepos(token, login, collection.startedAt, collection.endedAt, days);
  for (const day of days) day.repos = repos.get(day.date) ?? [];

  const named = days.reduce((sum, day) => sum + day.repos.reduce((s, r) => s + r.count, 0), 0);
  const unnamed = calendar.totalContributions - named;
  if (unnamed !== collection.restrictedContributionsCount) {
    console.warn(
      `[calendar] ${unnamed} contributions show as private, but GitHub reports ${collection.restrictedContributionsCount} private.`,
    );
  }

  return calendar;
}

// Places each public contribution on the calendar day it counts toward. A day
// never takes more than its own count; whatever is left of it is private.
async function getPublicRepos(
  token: string,
  login: string,
  startedAt: string,
  endedAt: string,
  days: ContributionDay[],
): Promise<Map<string, RepoCount[]>> {
  const start = Date.parse(startedAt);
  const end = Date.parse(endedAt);
  const windows: string[] = [];
  for (let from = start, i = 0; from < end; from += WINDOW_DAYS * DAY_MS, i++) {
    const to = Math.min(from + WINDOW_DAYS * DAY_MS, end);
    windows.push(
      `w${i}: contributionsCollection(from: "${new Date(from).toISOString()}", to: "${new Date(to).toISOString()}") { ${BREAKDOWN} }`,
    );
  }
  const data = await graphql(token, `query ($login: String!) { user(login: $login) { ${windows.join(' ')} } }`, {
    login,
  });
  const collections: Breakdown[] = Object.values(data?.user ?? {});
  if (collections.length !== windows.length) {
    throw new Error(`GitHub returned no contribution breakdown for ${login}.`);
  }

  const label = ({ nameWithOwner }: Repository) => {
    const [owner, name] = nameWithOwner.split('/');
    return (owner.toLowerCase() === login.toLowerCase() ? name : nameWithOwner).toLowerCase();
  };
  const date = (ms: number) => new Date(ms).toISOString().slice(0, 10);

  // A commit day's occurredAt is midnight where GitHub counted it, so the
  // nearest UTC midnight names the day. Other contributions carry exact times,
  // read in the calendar's own time zone (startedAt is its first midnight).
  const commitDay = (at: string) => date(Math.round(Date.parse(at) / DAY_MS) * DAY_MS);
  const offset = start - Math.round(start / DAY_MS) * DAY_MS;
  const eventDay = (at: string) => date(Date.parse(at) - offset);

  const room = new Map(days.map((day) => [day.date, day.contributionCount]));
  const placed = new Map<string, Map<string, number>>();
  // Time zones can disagree at midnight, so a contribution that doesn't fit
  // its own day may land on a neighbor with room.
  const place = (day: string, name: string, count: number) => {
    const ms = Date.parse(`${day}T00:00:00Z`);
    for (const candidate of [day, date(ms - DAY_MS), date(ms + DAY_MS)]) {
      const free = room.get(candidate) ?? 0;
      const n = Math.min(count, free);
      if (n === 0) continue;
      room.set(candidate, free - n);
      const repos = placed.get(candidate) ?? new Map<string, number>();
      repos.set(name, (repos.get(name) ?? 0) + n);
      placed.set(candidate, repos);
      count -= n;
      if (count === 0) return;
    }
  };

  // GitHub widens each window to whole days, so neighboring windows can return
  // the same commit day or event. Keyed by what they are, repeats collapse.
  const commits = new Map<string, { at: string; count: number; repository: Repository }>();
  const events = new Map<string, { at: string; repository: Repository }>();
  for (const c of collections) {
    for (const { repository, contributions } of c.commitContributionsByRepository) {
      for (const node of contributions.nodes) {
        commits.set(`${repository.nameWithOwner} ${node.occurredAt}`, { at: node.occurredAt, count: node.commitCount, repository });
      }
    }
    const byKind = {
      issue: c.issueContributionsByRepository,
      pr: c.pullRequestContributionsByRepository,
      review: c.pullRequestReviewContributionsByRepository,
    };
    for (const [kind, byRepository] of Object.entries(byKind)) {
      for (const { repository, contributions } of byRepository) {
        for (const node of contributions.nodes) events.set(`${kind} ${repository.nameWithOwner} ${node.occurredAt}`, { at: node.occurredAt, repository });
      }
    }
    for (const node of c.repositoryContributions.nodes) {
      events.set(`repo ${node.repository.nameWithOwner} ${node.occurredAt}`, { at: node.occurredAt, repository: node.repository });
    }
  }

  // Whole commit days first, then single events in time order.
  for (const { at, count, repository } of commits.values()) {
    if (!repository.isPrivate) place(commitDay(at), label(repository), count);
  }
  for (const { at, repository } of [...events.values()].sort((a, b) => a.at.localeCompare(b.at))) {
    if (!repository.isPrivate) place(eventDay(at), label(repository), 1);
  }

  return new Map(
    [...placed].map(([day, repos]) => [
      day,
      [...repos].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    ]),
  );
}

async function graphql(token: string, query: string, variables: Record<string, unknown>) {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 200);
    throw new Error(`GitHub GraphQL request failed with HTTP ${response.status}: ${detail}`);
  }
  const { data, errors } = await response.json();
  if (errors?.length) {
    throw new Error(`GitHub GraphQL error: ${errors.map((e: { message: string }) => e.message).join('; ')}`);
  }
  return data;
}
