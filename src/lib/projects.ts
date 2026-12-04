// The repositories pinned on the GitHub profile, for the page's project list.
// Pins are the source of truth: re-pin on GitHub and the next build follows.

import { graphql, repoLabel } from './github';

export interface Project {
  name: string; // as the hover box names it: "hippo", "apache/texera"
  url: string;
  description: string; // the first sentence of the GitHub description
  language?: string;
  stars: number;
}

const PINNED_QUERY = `
  query ($login: String!) {
    user(login: $login) {
      pinnedItems(first: 6, types: REPOSITORY) {
        nodes {
          ... on Repository { nameWithOwner url description isPrivate stargazerCount primaryLanguage { name } }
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
}

export async function getProjects(login: string): Promise<Project[]> {
  const data = await graphql(PINNED_QUERY, { login });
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
    }));
}

// "Terminal-first second brain for ADHD. Dump a thought…" is "Terminal-first
// second brain for ADHD": one line, and no period, like the page's other labels.
function firstSentence(text: string) {
  return text.split(/(?<=[.!?])\s/)[0].replace(/\.$/, '');
}
