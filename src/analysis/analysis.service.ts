import { Injectable } from '@nestjs/common';

import { GitService } from './git/git.service';
import { EslintRunner } from './runners/eslint.runner';
import { SemgrepRunner } from './runners/semgrep.runner';
import { GitleaksRunner } from './runners/gitleaks.runner';
import { JscpdRunner } from './runners/jscpd.runner';

import { AnalysisResponse } from './dto/analysis-response.dto';
import { AnalysisIssue } from './dto/analysis-issue.dto';

import { buildSummary } from './utils/summary.builder';
import { sortIssues } from './utils/sort.util';
import { RunAnalysisDto } from './dto/analysis-run.dto';
import {
  calculateHealthScore,
  getHealthGrade,
} from './utils/health-score.util';

@Injectable()
export class AnalysisService {
  constructor(
    private readonly gitService: GitService,
    private readonly eslintRunner: EslintRunner,
    private readonly semgrepRunner: SemgrepRunner,
    private readonly gitleaksRunner: GitleaksRunner,
    private readonly jscpdRunner: JscpdRunner,
  ) {}

  async runEslint(runAnalysisDto: RunAnalysisDto) {
    const path = await this.gitService.cloneRepository(
      runAnalysisDto.owner,
      runAnalysisDto.repo,
    );

    try {
      return await this.eslintRunner.run(path);
    } finally {
      await this.gitService.cleanupRepository(path);
    }
  }

  async runSecurity(runAnalysisDto: RunAnalysisDto) {
    const path = await this.gitService.cloneRepository(
      runAnalysisDto.owner,
      runAnalysisDto.repo,
    );

    try {
      return await this.semgrepRunner.run(path);
    } finally {
      await this.gitService.cleanupRepository(path);
    }
  }

  async runSecrets(runAnalysisDto: RunAnalysisDto) {
    const path = await this.gitService.cloneRepository(
      runAnalysisDto.owner,
      runAnalysisDto.repo,
    );

    try {
      return await this.gitleaksRunner.run(path);
    } finally {
      await this.gitService.cleanupRepository(path);
    }
  }

  async runDuplication(runAnalysisDto: RunAnalysisDto) {
    const path = await this.gitService.cloneRepository(
      runAnalysisDto.owner,
      runAnalysisDto.repo,
    );

    try {
      return await this.jscpdRunner.run(path);
    } finally {
      await this.gitService.cleanupRepository(path);
    }
  }

  // FINAL UNIFIED ENDPOINT
  async runAll(runAnalysisDto: RunAnalysisDto): Promise<AnalysisResponse> {
    const path = await this.gitService.cloneRepository(
      runAnalysisDto.owner,
      runAnalysisDto.repo,
    );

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
      const sortedIssues = sortIssues(issues);
      const limitedIssues = sortedIssues.slice(0, 100); // Limit to top 100 issues

      const healthScore = calculateHealthScore(issues);
      const healthGrade = getHealthGrade(healthScore);

      return {
        repository: `${runAnalysisDto.owner}/${runAnalysisDto.repo}`,
        branch: 'main',
        analyzedAt: new Date(),
        summary: buildSummary(issues),
        health: {
          score: healthScore,
          grade: healthGrade,
        },

        issues: limitedIssues,
      };
    } finally {
      await this.gitService.cleanupRepository(path);
    }
  }
}
