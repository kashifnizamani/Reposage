import { Injectable } from '@nestjs/common';

import { GitService } from './git/git.service';
import { EslintRunner } from './runners/eslint.runner';
import { SemgrepRunner } from './runners/semgrep.runner';
import { GitleaksRunner } from './runners/gitleaks.runner';
import { JscpdRunner } from './runners/jscpd.runner';

import { AnalysisResponse, AnalysisIssue } from './types/analysis.types';

import { buildSummary } from './utils/summary.builder';

@Injectable()
export class AnalysisService {
  constructor(
    private readonly gitService: GitService,
    private readonly eslintRunner: EslintRunner,
    private readonly semgrepRunner: SemgrepRunner,
    private readonly gitleaksRunner: GitleaksRunner,
    private readonly jscpdRunner: JscpdRunner,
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

  async runDuplication(owner: string, repo: string) {
    const path = await this.gitService.cloneRepository(owner, repo);

    try {
      return await this.jscpdRunner.run(path);
    } finally {
      await this.gitService.cleanupRepository(path);
    }
  }

  // FINAL UNIFIED ENDPOINT
  async runAll(owner: string, repo: string): Promise<AnalysisResponse> {
    const path = await this.gitService.cloneRepository(owner, repo);

    try {
      const [eslint, security, secrets, duplication] = await Promise.all([
        this.eslintRunner.run(path),
        this.semgrepRunner.run(path),
        this.gitleaksRunner.run(path),
        this.jscpdRunner.run(path),
      ]);

      const issues: AnalysisIssue[] = [
        ...eslint,
        ...security,
        ...secrets,
        ...duplication,
      ];

      return {
        repository: `${owner}/${repo}`,
        branch: 'main',
        analyzedAt: new Date(),
        summary: buildSummary(issues),
        issues,
      };
    } finally {
      await this.gitService.cleanupRepository(path);
    }
  }
}
