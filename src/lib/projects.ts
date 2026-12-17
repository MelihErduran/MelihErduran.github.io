// What GitHub knows about the projects on the page: the repositories pinned on
// the profile, and your latest commits to each repository shown.

import { graphql, repoLabel } from './github';

export interface Commit {
  message: string; // the first line, lowercase: "add a metro-style hover box …"
  date: string; // "dec 3", with the year once it isn't this year's
}

export interface Pin {
  repo: string; // "MelihErduran/Hippo"
  name: string; // as the hover box names it: "hippo", "apache/texera"
  language?: string;
  description: string; // the first sentence of the GitHub description
  commits: Commit[]; // your latest, newest first
}

// Commits come back in UTC. The chart counts a day where you were, so the
// list does too: a commit at 8pm Pacific belongs to that day, not the next.
const TIME_ZONE = 'America/Los_Angeles';
const COMMITS = 3;

const USER_QUERY = `query ($login: String!) { user(login: $login) { id } }`;

const REPOSITORY = `
  isPrivate
  defaultBranchRef {
    target {
      ... on Commit { history(first: ${COMMITS}, author: { id: $id }) { nodes { messageHeadline committedDate } } }
    }
  }
`;

const PINS_QUERY = `
  query ($login: String!, $id: ID!) {
    user(login: $login) {
      pinnedItems(first: 6, types: REPOSITORY) {
        nodes { ... on Repository { nameWithOwner description primaryLanguage { name } ${REPOSITORY} } }
      }
    }
  }
`;

const COMMITS_QUERY = `
  query ($owner: String!, $name: String!, $id: ID!) {
    repository(owner: $owner, name: $name) { ${REPOSITORY} }
  }
`;

interface Repository {
  isPrivate: boolean;
  defaultBranchRef: { target: { history?: { nodes: { messageHeadline: string; committedDate: string }[] } } } | null;
}

interface PinnedRepository extends Repository {
  nameWithOwner: string;
  description: string | null;
  primaryLanguage: { name: string } | null;
}

async function getUserId(login: string): Promise<string> {
  const id = (await graphql(USER_QUERY, { login }))?.user?.id;
  if (!id) {
    throw new Error(`GitHub returned no user ${login}.`);
  }
  return id;
}

const commitsOf = ({ defaultBranchRef }: Repository): Commit[] =>
  (defaultBranchRef?.target.history?.nodes ?? []).map((commit) => ({
    message: commit.messageHeadline.replace(/\.$/, '').toLowerCase(),
    date: day(commit.committedDate),
  }));

// In the profile's order. Re-pin on GitHub and the next build follows.
export async function getPins(login: string): Promise<Pin[]> {
  const data = await graphql(PINS_QUERY, { login, id: await getUserId(login) });
  const pinned: PinnedRepository[] | undefined = data?.user?.pinnedItems?.nodes;
  if (!pinned) {
    throw new Error(`GitHub returned no pinned repositories for ${login}.`);
  }

  // A private pin shows only to its owner's token. It never reaches the page.
  return pinned
    .filter((repo) => !repo.isPrivate)
    .map((repo) => ({
      repo: repo.nameWithOwner,
      name: repoLabel(repo.nameWithOwner, login),
      language: repo.primaryLanguage?.name.toLowerCase(),
      description: firstSentence(repo.description ?? '').toLowerCase(),
      commits: commitsOf(repo),
    }));
}

// Your latest commits to one repository, pinned or not.
export async function getCommits(login: string, repo: string): Promise<Commit[]> {
  const [owner, name] = repo.split('/');
  const data = await graphql(COMMITS_QUERY, { owner, name, id: await getUserId(login) });
  const repository: Repository | undefined = data?.repository;
  // A private repository opens only for its owner's token. Visitors would get
  // a 404 from its link, and its commits aren't theirs to read.
  if (!repository || repository.isPrivate) {
    throw new Error(`${repo} is not a public repository. Remove its repo from the project list.`);
  }
  return commitsOf(repository);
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
