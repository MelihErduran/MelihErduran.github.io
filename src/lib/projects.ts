// Your latest commits to each repository in the page's project list.

import { graphql } from './github';

export interface Commit {
  message: string; // the first line, lowercase: "add a metro-style hover box …"
  date: string; // "dec 3", with the year once it isn't this year's
}

// Commits come back in UTC. The chart counts a day where you were, so the
// list does too: a commit at 8pm Pacific belongs to that day, not the next.
const TIME_ZONE = 'America/Los_Angeles';
const COMMITS = 3;

const USER_QUERY = `query ($login: String!) { user(login: $login) { id } }`;

const COMMITS_QUERY = `
  query ($owner: String!, $name: String!, $id: ID!) {
    repository(owner: $owner, name: $name) {
      isPrivate
      defaultBranchRef {
        target {
          ... on Commit { history(first: ${COMMITS}, author: { id: $id }) { nodes { messageHeadline committedDate } } }
        }
      }
    }
  }
`;

interface Repository {
  isPrivate: boolean;
  defaultBranchRef: { target: { history?: { nodes: { messageHeadline: string; committedDate: string }[] } } } | null;
}

// Newest first, keyed by repository: "MelihErduran/vibes".
export async function getCommits(login: string, repos: string[]): Promise<Map<string, Commit[]>> {
  const id = (await graphql(USER_QUERY, { login }))?.user?.id;
  if (!id) {
    throw new Error(`GitHub returned no user ${login}.`);
  }

  return new Map(
    await Promise.all(
      repos.map(async (repo): Promise<[string, Commit[]]> => {
        const [owner, name] = repo.split('/');
        const repository: Repository | undefined = (await graphql(COMMITS_QUERY, { owner, name, id }))?.repository;
        // A private repository opens only for its owner's token. Visitors
        // would get a 404 from its link, and its commits aren't theirs to read.
        if (!repository || repository.isPrivate) {
          throw new Error(`${repo} is not a public repository. Remove its repo from the project list.`);
        }
        const commits = (repository.defaultBranchRef?.target.history?.nodes ?? []).map((commit) => ({
          message: commit.messageHeadline.replace(/\.$/, '').toLowerCase(),
          date: day(commit.committedDate),
        }));
        return [repo, commits];
      }),
    ),
  );
}

const dayOf = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: TIME_ZONE });
const yearOf = new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: TIME_ZONE });

function day(at: string) {
  const date = new Date(at);
  const year = yearOf.format(date);
  return (year === yearOf.format(new Date()) ? dayOf.format(date) : `${dayOf.format(date)}, ${year}`).toLowerCase();
}
