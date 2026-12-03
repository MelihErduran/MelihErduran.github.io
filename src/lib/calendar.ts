// GitHub's contribution calendar, fetched once at build time.

export type ContributionLevel =
  | 'NONE'
  | 'FIRST_QUARTILE'
  | 'SECOND_QUARTILE'
  | 'THIRD_QUARTILE'
  | 'FOURTH_QUARTILE';

export interface ContributionDay {
  date: string; // YYYY-MM-DD
  weekday: number; // 0 is Sunday
  contributionCount: number;
  contributionLevel: ContributionLevel;
}

export interface ContributionCalendar {
  totalContributions: number;
  weeks: { contributionDays: ContributionDay[] }[];
}

const LEVELS = new Set<string>([
  'NONE',
  'FIRST_QUARTILE',
  'SECOND_QUARTILE',
  'THIRD_QUARTILE',
  'FOURTH_QUARTILE',
]);

const QUERY = `
  query ($login: String!) {
    user(login: $login) {
      contributionsCollection {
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

// Every failure throws, and a throw fails the build. Pages then keeps serving
// the last good deploy, so the site never shows an empty chart.
export async function getCalendar(login: string): Promise<ContributionCalendar> {
  const token = import.meta.env.GH_CONTRIB_TOKEN;
  if (!token) {
    throw new Error(
      'GH_CONTRIB_TOKEN is not set. Locally, put the output of `gh auth token` in .env; in Actions, set it in the build step\'s env.',
    );
  }

  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: QUERY, variables: { login } }),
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

  const calendar: ContributionCalendar | undefined = data?.user?.contributionsCollection?.contributionCalendar;
  const days = calendar?.weeks.flatMap((week) => week.contributionDays) ?? [];
  if (!calendar || days.length === 0) {
    throw new Error(`GitHub returned no contribution calendar for ${login}.`);
  }

  // A level we have no gray for would draw an unfilled square.
  const odd = days.find((day) => !LEVELS.has(day.contributionLevel));
  if (odd) {
    throw new Error(`Unknown contributionLevel ${odd.contributionLevel} on ${odd.date}.`);
  }

  return calendar;
}
