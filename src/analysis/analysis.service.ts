import { Injectable } from '@nestjs/common';
import { GitService } from './git/git.service';
import { EslintRunner } from './runners/eslint.runner';

@Injectable()
export class AnalysisService {
  constructor(
    private readonly gitService: GitService,
    private readonly eslintRunner: EslintRunner,
  ) {}

  async analyze(owner: string, repo: string, branch = 'main') {
    const repoPath = await this.gitService.cloneRepository(owner, repo, branch);

    try {
      const eslintResult = await this.eslintRunner.run(repoPath);

      return {
        repository: `${owner}/${repo}`,
        branch,
        analysisTimestamp: new Date(),
        tools: {
          eslint: eslintResult,
        },
      };
    } finally {
      await this.gitService.cleanupRepository(repoPath);
    }
  }
}
