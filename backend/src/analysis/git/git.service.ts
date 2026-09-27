import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import simpleGit, { SimpleGit } from 'simple-git';
import * as os from 'os';
import { randomUUID } from 'crypto';

@Injectable()
export class GitService {
  private readonly logger = new Logger(GitService.name);

  /**
   * Clones a public GitHub repository into a unique temp directory.
   * Does NOT force a branch — clones the repo's default branch.
   * Shallow clone (depth 1): only the latest commit.
   */
  async cloneRepository(owner: string, repo: string): Promise<string> {
    const tempDir = path.join(
      os.tmpdir(),
      'reposage-analysis',
      `repo-${randomUUID()}`,
    );
    const repoUrl = `https://github.com/${owner}/${repo}.git`;

    this.logger.log(`Cloning ${repoUrl} → ${tempDir}`);

    const git: SimpleGit = simpleGit();

    try {
      await git.clone(repoUrl, tempDir, ['--depth', '1']);
      this.logger.log('Clone complete');
      return tempDir;
    } catch (error: any) {
      this.logger.error('Clone failed', error.message);
      throw new Error(`Failed to clone ${owner}/${repo}: ${error.message}`);
    }
  }

  /**
   * Returns the branch that was actually cloned (the repo's default branch,
   * e.g. "main", "master", "develop"). Falls back to "main" if it can't be read.
   */
  async getCurrentBranch(repoPath: string): Promise<string> {
    try {
      const git: SimpleGit = simpleGit(repoPath);
      const branch = (await git.revparse(['--abbrev-ref', 'HEAD'])).trim();
      return branch && branch !== 'HEAD' ? branch : 'main';
    } catch (error: any) {
      this.logger.warn(`Could not read branch name: ${error.message}`);
      return 'main';
    }
  }

  async cleanupRepository(repoPath: string): Promise<void> {
    try {
      await fs.promises.rm(repoPath, { recursive: true, force: true });
      this.logger.log(`Cleaned up ${repoPath}`);
    } catch (error: any) {
      this.logger.warn(`Cleanup failed for ${repoPath}: ${error.message}`);
    }
  }
}
