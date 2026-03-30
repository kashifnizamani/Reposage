export interface ParsedGithubUrl {
  owner: string;
  repo: string;
}

/**
 * Parses a GitHub repo URL into owner and repo name.
 * Accepts:
 *   https://github.com/owner/repo
 *   https://github.com/owner/repo/
 *   https://github.com/owner/repo.git
 *   https://github.com/owner/repo/tree/main  (ignores everything after repo name)
 *
 * Throws a plain Error with a user-friendly message if the URL is invalid.
 */
export function parseGithubUrl(url: string): ParsedGithubUrl {
  let parsed: URL;

  try {
    parsed = new URL(url.trim());
  } catch {
    throw new Error('Invalid URL format');
  }

  if (parsed.hostname !== 'github.com') {
    throw new Error('Only GitHub repositories are supported');
  }

  // pathname = '/owner/repo' or '/owner/repo/' or '/owner/repo/tree/main' etc.
  const parts = parsed.pathname
    .replace(/\.git$/, '') // strip trailing .git
    .split('/')
    .filter(Boolean); // remove empty strings from leading/trailing slashes

  if (parts.length < 2) {
    throw new Error(
      'URL must point to a repository — expected format: https://github.com/owner/repo',
    );
  }

  const [owner, repo] = parts;

  // Basic sanity check — GitHub usernames and repo names only allow these chars
  const validPattern = /^[a-zA-Z0-9_.-]+$/;

  if (!validPattern.test(owner) || !validPattern.test(repo)) {
    throw new Error('Invalid owner or repository name in URL');
  }

  return { owner, repo };
}
