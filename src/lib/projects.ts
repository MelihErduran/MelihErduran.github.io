// The repositories pinned on the GitHub profile, for the page's project list.
// Pins are the source of truth: re-pin on GitHub and the next build follows.

import { graphql, repoLabel } from './github';

export interface Commit {
  message: string; // the first line, lowercase: "add a metro-style hover box …"
  date: string; // "dec 3", with the year once it isn't this year's
}

export interface Project {
  name: string; // as the hover box names it: "hippo", "apache/texera"
  url: string;
  description: string; // the first sentence of the GitHub description
  language?: string;
  stars: number;
  commits: Commit[]; // your latest, newest first
}

// Commits come back in UTC. The chart counts a day where you were, so the
// list does too: a commit at 8pm Pacific belongs to that day, not the next.
const TIME_ZONE = 'America/Los_Angeles';
const COMMITS = 3;

const USER_QUERY = `query ($login: String!) { user(login: $login) { id } }`;

const PINNED_QUERY = `
  query ($login: String!, $id: ID!) {
    user(login: $login) {
      pinnedItems(first: 6, types: REPOSITORY) {
        nodes {
          ... on Repository {
            nameWithOwner url description isPrivate stargazerCount primaryLanguage { name }
            defaultBranchRef {
              target {
                ... on Commit { history(first: ${COMMITS}, author: { id: $id }) { nodes { messageHeadline committedDate } } }
              }
            }
          }
        }
      }
    }
  }
`;

interface PinnedRepository {
  nameWithOwner: string;
  url: string;
  description: string | null;
  isPrivate: boolean;
  stargazerCount: number;
  primaryLanguage: { name: string } | null;
  defaultBranchRef: { target: { history?: { nodes: { messageHeadline: string; committedDate: string }[] } } } | null;
}

export async function getProjects(login: string): Promise<Project[]> {
  const id = (await graphql(USER_QUERY, { login }))?.user?.id;
  if (!id) {
    throw new Error(`GitHub returned no user ${login}.`);
  }
  const data = await graphql(PINNED_QUERY, { login, id });
  const pinned: PinnedRepository[] | undefined = data?.user?.pinnedItems?.nodes;
  if (!pinned) {
    throw new Error(`GitHub returned no pinned repositories for ${login}.`);
  }

  // A private pin shows only to its owner's token. It never reaches the page.
  return pinned
    .filter((repo) => !repo.isPrivate)
    .map((repo) => ({
      name: repoLabel(repo.nameWithOwner, login),
      url: repo.url,
      description: firstSentence(repo.description ?? '').toLowerCase(),
      language: repo.primaryLanguage?.name.toLowerCase(),
      stars: repo.stargazerCount,
      commits: (repo.defaultBranchRef?.target.history?.nodes ?? []).map((commit) => ({
        message: commit.messageHeadline.replace(/\.$/, '').toLowerCase(),
        date: day(commit.committedDate),
      })),
    }));
}

// "Terminal-first second brain for ADHD. Dump a thought…" is "Terminal-first
// second brain for ADHD": one line, and no period, like the page's other labels.
function firstSentence(text: string) {
  return text.split(/(?<=[.!?])\s/)[0].replace(/\.$/, '');
}

const dayOf = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: TIME_ZONE });
const yearOf = new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: TIME_ZONE });

function day(at: string) {
  const date = new Date(at);
  const year = yearOf.format(date);
  return (year === yearOf.format(new Date()) ? dayOf.format(date) : `${dayOf.format(date)}, ${year}`).toLowerCase();
}
