import * as fs from 'fs';
import * as path from 'path';

/** Folders that never contain the project's own source code. */
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  'coverage',
  'vendor',
  '.next',
  '.nuxt',
  'target',
  '__pycache__',
  '.venv',
  'venv',
  'env',
  'bower_components',
  'site-packages',
  '.tox',
]);

const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  '.js': 'JavaScript/TypeScript',
  '.jsx': 'JavaScript/TypeScript',
  '.mjs': 'JavaScript/TypeScript',
  '.cjs': 'JavaScript/TypeScript',
  '.ts': 'JavaScript/TypeScript',
  '.tsx': 'JavaScript/TypeScript',
  '.py': 'Python',
  '.java': 'Java',
  '.kt': 'Kotlin',
  '.go': 'Go',
  '.rb': 'Ruby',
  '.php': 'PHP',
  '.cs': 'C#',
  '.c': 'C',
  '.h': 'C',
  '.cpp': 'C++',
  '.cc': 'C++',
  '.hpp': 'C++',
  '.rs': 'Rust',
  '.swift': 'Swift',
  '.dart': 'Dart',
  '.scala': 'Scala',
};

/** Languages whose code quality RepoSage checks (and the tool that does it). */
export const CODE_QUALITY_TOOLS: Record<string, string> = {
  'JavaScript/TypeScript': 'ESLint',
  Python: 'Ruff',
};

const MAX_FILES = 50_000;

/**
 * Counts source files per language (by extension), skipping dependency and
 * build folders. Never throws — returns what it could count.
 */
export async function detectLanguages(
  repoPath: string,
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  let seen = 0;

  async function walk(dir: string): Promise<void> {
    if (seen >= MAX_FILES) return;
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (seen >= MAX_FILES) return;
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) await walk(path.join(dir, entry.name));
      } else if (entry.isFile()) {
        seen++;
        if (entry.name.endsWith('.min.js')) continue;
        const language =
          LANGUAGE_BY_EXTENSION[path.extname(entry.name).toLowerCase()];
        if (language) counts[language] = (counts[language] ?? 0) + 1;
      }
    }
  }

  await walk(repoPath);
  return counts;
}

/**
 * Which languages had their code quality checked, and which notable ones
 * (at least `minFiles` files) did not.
 */
export function codeQualityCoverage(
  languages: Record<string, number>,
  minFiles = 3,
) {
  const checked = Object.keys(languages).filter((l) => CODE_QUALITY_TOOLS[l]);
  const notChecked = Object.entries(languages)
    .filter(([l, files]) => !CODE_QUALITY_TOOLS[l] && files >= minFiles)
    .sort((a, b) => b[1] - a[1])
    .map(([language, files]) => ({ language, files }));
  return { checked, notChecked };
}
