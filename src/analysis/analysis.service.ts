import { Injectable } from '@nestjs/common';
import { GitService } from './git/git.service';
import { EslintRunner } from './runners/eslint.runner';
import { SemgrepRunner } from './runners/semgrep.runner';
import { GitleaksRunner } from './runners/gitleaks.runner';

@Injectable()
export class AnalysisService {
  constructor(
    private readonly gitService: GitService,
    private readonly eslintRunner: EslintRunner,
    private readonly semgrepRunner: SemgrepRunner,
    private readonly gitleaksRunner: GitleaksRunner,
  ) {}

  async runEslint(owner: string, repo: string) {
    const path = await this.gitService.cloneRepository(owner, repo);
    try {
      return await this.eslintRunner.run(path);
    } finally {
      await this.gitService.cleanupRepository(path);
    }
  }

  async runSecurity(owner: string, repo: string) {
    const path = await this.gitService.cloneRepository(owner, repo);
    try {
      return await this.semgrepRunner.run(path);
    } finally {
      await this.gitService.cleanupRepository(path);
    }
  }

  async runSecrets(owner: string, repo: string) {
    const path = await this.gitService.cloneRepository(owner, repo);
    try {
      return await this.gitleaksRunner.run(path);
    } finally {
      await this.gitService.cleanupRepository(path);
    }
  }

  async runAll(owner: string, repo: string) {
    const path = await this.gitService.cloneRepository(owner, repo);

    try {
      const [eslint, security, secrets] = await Promise.all([
        this.eslintRunner.run(path),
        this.semgrepRunner.run(path),
        this.gitleaksRunner.run(path),
      ]);

      return {
        repository: `${owner}/${repo}`,
        eslint,
        security,
        secrets,
      };
    } finally {
      await this.gitService.cleanupRepository(path);
    }
  }
}
