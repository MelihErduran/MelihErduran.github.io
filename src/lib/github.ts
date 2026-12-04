// How the site talks to GitHub: GraphQL at build time, with the token from
// GH_CONTRIB_TOKEN. Every failure throws, and a throw fails the build. Pages
// then keeps serving the last good deploy, so the site never shows an empty chart.

export async function graphql(query: string, variables: Record<string, unknown>) {
  const token = import.meta.env.GH_CONTRIB_TOKEN;
  if (!token) {
    throw new Error(
      'GH_CONTRIB_TOKEN is not set. Locally, put the output of `gh auth token` in .env; in Actions, set it in the build step\'s env.',
    );
  }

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

// How the page names a repository: your own by name, anyone else's with its
// owner, all lowercase. "MelihErduran/Hippo" is "hippo"; "apache/texera" stays.
export function repoLabel(nameWithOwner: string, login: string) {
  const [owner, name] = nameWithOwner.split('/');
  return (owner.toLowerCase() === login.toLowerCase() ? name : nameWithOwner).toLowerCase();
}
