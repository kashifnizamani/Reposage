import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import simpleGit, { SimpleGit } from 'simple-git';
import * as os from 'os';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class GitService {
  private readonly logger = new Logger(GitService.name);

  /**
   * Clones a public GitHub repository into a unique temp directory.
   * Does NOT force a branch — clones the repo's default branch.
   * Falls back to shallow clone if full clone fails (large repos).
   */
  async cloneRepository(owner: string, repo: string): Promise<string> {
    const tempDir = path.join(
      os.tmpdir(),
      'reposage-analysis',
      `repo-${uuidv4()}`,
    );
    const repoUrl = `https://github.com/${owner}/${repo}.git`;

    this.logger.log(`Cloning ${repoUrl} → ${tempDir}`);

    const git: SimpleGit = simpleGit();

    try {
      // Shallow clone (depth 1): only the latest commit.
      await git.clone(repoUrl, tempDir, ['--depth', '1']);
      this.logger.log('Clone complete');
      return tempDir;
    } catch (error: any) {
      this.logger.error('Clone failed', error.message);
      throw new Error(`Failed to clone ${owner}/${repo}: ${error.message}`);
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
