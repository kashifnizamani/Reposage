import * as fs from 'fs';
import * as path from 'path';

/**
 * Resolves the JS entry file of a CLI package installed in RepoSage's OWN
 * node_modules (e.g. eslint/bin/eslint.js), so it can be run as:
 *
 *   "<node executable>" "<entry file>" ...args
 *
 * Why: running `npx tool` or `node_modules/.bin/tool` from inside a cloned
 * (untrusted) repository lets that repository supply its own fake binary
 * (e.g. a committed node_modules/.bin/jscpd, or node.bat / node.exe at the repo
 * root on Windows). Calling the Node executable and the entry file by absolute
 * path removes both attack routes.
 *
 * Returns null if the package is not installed locally.
 */
export function resolveLocalNodeBin(
  packageName: string,
  binName: string = packageName,
): string | null {
  try {
    const pkgDir = path.join(process.cwd(), 'node_modules', packageName);
    const pkgJsonPath = path.join(pkgDir, 'package.json');
    if (!fs.existsSync(pkgJsonPath)) return null;

    const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8'));
    const binField = pkgJson.bin;
    const relBin: string | undefined =
      typeof binField === 'string' ? binField : binField?.[binName];

    if (!relBin) return null;

    const binPath = path.join(pkgDir, relBin);
    return fs.existsSync(binPath) ? binPath : null;
  } catch {
    return null;
  }
}

/** Builds a shell-safe command that runs a JS entry file with the current Node. */
export function nodeCommand(entryFile: string): string {
  return `${quote(process.execPath)} ${quote(entryFile)}`;
}

/** Wraps a path in double quotes so paths containing spaces work on all OSes. */
export function quote(value: string): string {
  return `"${value.replace(process.platform === 'win32' ? /"/g : /[\\"$`]/g, '\\$&')}"`;
}

/**
 * Converts any tool-reported path (absolute or relative) into a clean
 * repo-relative path with forward slashes, e.g. "src/app.ts".
 *
 * Without this, ESLint reported absolute temp paths like
 * /tmp/reposage-analysis/repo-<uuid>/src/app.ts, which changed on every run
 * and broke the analysis diff.
 */
export function toRepoRelativePath(repoPath: string, filePath: string): string {
  if (!filePath) return filePath;
  const absolute = path.resolve(repoPath, filePath);
  const relative = path.relative(repoPath, absolute);
  if (
    relative === '..' ||
    relative.startsWith('..' + path.sep) ||
    path.isAbsolute(relative)
  ) {
    throw new Error('Scanner reported a path outside the repository');
  }
  return relative.split(path.sep).join('/');
}

/**
 * Like toRepoRelativePath, but returns null instead of throwing for paths
 * outside the repository, so one odd finding is skipped (and logged by the
 * runner) without discarding the tool's other results.
 */
export function safeRepoRelativePath(
  repoPath: string,
  filePath: string,
): string | null {
  try {
    return toRepoRelativePath(repoPath, filePath);
  } catch {
    return null;
  }
}
