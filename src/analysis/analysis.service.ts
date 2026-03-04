import { Injectable } from '@nestjs/common';
import { GitService } from './git/git.service';
import { EslintRunner } from './runners/eslint.runner';
import { SemgrepRunner } from './runners/semgrep.runner';

@Injectable()
export class AnalysisService {
  constructor(
    private readonly gitService: GitService,
    private readonly eslintRunner: EslintRunner,
    private readonly semgrepRunner: SemgrepRunner,
  ) {}

  async analyze(owner: string, repo: string, branch = 'main') {
    const repoPath = await this.gitService.cloneRepository(owner, repo, branch);

    try {
      const eslintResult = await this.eslintRunner.run(repoPath);
      const securityResult = await this.semgrepRunner.run(repoPath);

      return {
        repository: `${owner}/${repo}`,
        branch,
        analysisTimestamp: new Date(),
        tools: {
          eslint: eslintResult,
          semgrep: securityResult,
        },
      };
    } finally {
      await this.gitService.cleanupRepository(repoPath);
    }
  }
}
