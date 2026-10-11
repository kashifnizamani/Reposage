import * as fs from 'fs';
import * as path from 'path';

/** Folders that are never "the project's own code". */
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
  'bower_components',
]);

/** Source-code extensions counted towards lines of code (config/lock files excluded). */
const CODE_EXTENSIONS = new Set([
  '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.vue', '.svelte',
  '.py', '.java', '.kt', '.go', '.rb', '.php', '.cs', '.rs', '.swift', '.scala',
  '.c', '.h', '.cpp', '.hpp', '.cc',
  '.html', '.css', '.scss', '.sass', '.less',
  '.sql', '.sh', '.dart',
]);

const MAX_FILE_BYTES = 1024 * 1024; // skip files > 1 MB (usually generated/minified)
const MAX_FILES = 20_000; // safety cap for huge repos

/**
 * Counts non-empty lines of source code in a cloned repository.
 * Never throws — returns 0 if anything goes wrong, and the health score
 * then falls back to its minimum-size assumption.
 */
export async function countLinesOfCode(repoPath: string, strict = false): Promise<number> {
  let total = 0;
  let filesSeen = 0;

  async function walk(dir: string): Promise<void> {
    if (filesSeen >= MAX_FILES) throw new Error('Source line counting exceeded the 20,000-file limit');

    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch (error) {
      if (strict) throw error;
      return;
    }

    for (const entry of entries) {
      if (filesSeen >= MAX_FILES) throw new Error('Source line counting exceeded the 20,000-file limit');

      const fullPath = path.join(dir, entry.name);

      // Dirent.isDirectory()/isFile() are false for symlinks, so symlinks are skipped.
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) {
          await walk(fullPath);
        }
        continue;
      }

      if (!entry.isFile()) continue;

      const ext = path.extname(entry.name).toLowerCase();
      if (!CODE_EXTENSIONS.has(ext)) continue;
      if (entry.name.endsWith('.min.js') || entry.name.endsWith('.min.css')) continue;

      filesSeen++;

      try {
        const stat = await fs.promises.stat(fullPath);
        if (stat.size > MAX_FILE_BYTES) continue;

        const content = await fs.promises.readFile(fullPath, 'utf-8');
        for (const line of content.split('\n')) {
          if (line.trim().length > 0) total++;
        }
      } catch {
        // unreadable file — ignore
      }
    }
  }

  try {
    await walk(repoPath);
  } catch (error) {
    if (strict) throw error;
    return 0;
  }

  return total;
}
