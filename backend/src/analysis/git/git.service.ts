import { toolEnvironment } from '../utils/tool-environment.util';
import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { simpleGit, SimpleGit } from 'simple-git';
import * as os from 'os';
import { randomUUID } from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import axios from 'axios';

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

    try {
      // Size/visibility pre-check. The GitHub API allows only 60 anonymous
      // requests per hour, so if it can't answer we still try the clone
      // (private repositories fail at clone time anyway: no credentials).
      const maxSizeKb = Number(process.env.MAX_REPOSITORY_SIZE_KB) || 100_000;
      let meta: { private?: boolean; size?: number } | null = null;
      try {
        meta = (
          await axios.get(`https://api.github.com/repos/${owner}/${repo}`, {
            timeout: 15_000,
          })
        ).data;
      } catch (error: any) {
        this.logger.warn(
          `GitHub metadata unavailable for ${owner}/${repo} (${error?.response?.status ?? error?.message}); cloning without the size check`,
        );
      }
      if (meta?.private)
        throw new Error('Only public repositories can be analyzed');
      if (meta?.size && meta.size > maxSizeKb)
        throw new Error(
          `This repository is too large to analyze (${Math.round(meta.size / 1024)} MB; limit ${Math.round(maxSizeKb / 1024)} MB)`,
        );
      await promisify(execFile)(
        'git',
        ['clone', '--depth', '1', '--', repoUrl, tempDir],
        {
          timeout: 120_000,
          maxBuffer: 1024 * 1024,
          env: toolEnvironment(),
        },
      );
      this.logger.log('Clone complete');
      return tempDir;
    } catch (error: any) {
      await this.cleanupRepository(tempDir);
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

  async getCommitSha(repoPath: string): Promise<string> {
    return (await simpleGit(repoPath).revparse(['HEAD'])).trim();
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
