/** Immutable GitHub evidence link. Reject paths that leave the repository. */
export function sourceUrl(
  fullName: string,
  sha: string | null,
  file: string,
  line?: number | null,
): string | null {
  if (
    !sha ||
    !/^[a-f0-9]{40,64}$/.test(sha) ||
    !/^[\w.-]+\/[\w.-]+$/.test(fullName)
  )
    return null;
  const parts = file.replace(/\\/g, '/').split('/');
  if (!file || parts.some((part) => !part || part === '..' || part === '.'))
    return null;
  return `https://github.com/${fullName}/blob/${sha}/${parts.map(encodeURIComponent).join('/')}${line && line > 0 ? `#L${line}` : ''}`;
}
