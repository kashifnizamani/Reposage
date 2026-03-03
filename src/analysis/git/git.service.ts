import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import simpleGit, { SimpleGit } from 'simple-git';
import { randomUUID } from 'crypto';

@Injectable()
export class GitService {
  private readonly logger = new Logger(GitService.name);

  /**
   * Clones a public GitHub repository into a temporary directory.
   * Returns the absolute path of the cloned repository.
   */
  async cloneRepository(
    owner: string,
    repo: string,
    branch: string = 'main',
  ): Promise<string> {
    const tempDir = this.createTempDirectory();

    const repoUrl = `https://github.com/${owner}/${repo}.git`;

    this.logger.log(`Cloning ${repoUrl} into ${tempDir}`);

    const git: SimpleGit = simpleGit();

    try {
      await git.clone(repoUrl, tempDir, ['--branch', branch]);
      this.logger.log(`Repository cloned successfully.`);
      return tempDir;
    } catch (error) {
      this.logger.error(`Failed to clone repository`, error);
      throw new Error(`Git clone failed: ${error.message}`);
    }
  }

  /**
   * Deletes the temporary repository directory.
   */
  async cleanupRepository(repoPath: string): Promise<void> {
    try {
      await fs.promises.rm(repoPath, { recursive: true, force: true });
      this.logger.log(`Cleaned up temp directory: ${repoPath}`);
    } catch (error) {
      this.logger.error(`Failed to clean up directory`, error);
    }
  }

  /**
   * Creates a unique temporary directory inside project root.
   */
  private createTempDirectory(): string {
    const baseTempPath = path.join(process.cwd(), 'reposage-temp');

    if (!fs.existsSync(baseTempPath)) {
      fs.mkdirSync(baseTempPath);
    }

    const uniqueFolder = `repo-${randomUUID()}`;
    const fullPath = path.join(baseTempPath, uniqueFolder);

    fs.mkdirSync(fullPath);

    return fullPath;
  }
}
