// GitHub's contribution calendar, in the shape its GraphQL API returns.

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

const LEVELS: ContributionLevel[] = [
  'NONE',
  'FIRST_QUARTILE',
  'SECOND_QUARTILE',
  'THIRD_QUARTILE',
  'FOURTH_QUARTILE',
];

const DAY_MS = 86_400_000;

// Fake data for building the layout: a generated year ending today, split
// into Sunday-first weeks so the first and last weeks are partial, as on
// GitHub. Seeded, so every build draws the same year.
export async function getCalendar(): Promise<ContributionCalendar> {
  let seed = 20261203;
  const random = () => {
    // mulberry32
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const now = new Date();
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const start = Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), now.getUTCDate());

  const weeks: ContributionCalendar['weeks'] = [];
  let totalContributions = 0;

  for (let t = start; t <= end; t += DAY_MS) {
    const day = new Date(t);
    const weekday = day.getUTCDay();
    if (weekday === 0 || weeks.length === 0) weeks.push({ contributionDays: [] });

    // Skewed toward quiet days, with every level present.
    const level = Math.min(4, Math.floor(random() ** 1.6 * 5));
    const contributionCount = level === 0 ? 0 : level * 3 - 2 + Math.floor(random() * 3);
    totalContributions += contributionCount;

    weeks[weeks.length - 1].contributionDays.push({
      date: day.toISOString().slice(0, 10),
      weekday,
      contributionCount,
      contributionLevel: LEVELS[level],
    });
  }

  return { totalContributions, weeks };
}
