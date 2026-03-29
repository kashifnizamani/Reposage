import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';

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
import { JobStore, AnalysisJob } from './jobs/job.store';
import {
  calculateHealthScore,
  getHealthGrade,
} from './utils/health-score.util';
import { get } from 'axios';

@Injectable()
export class AnalysisService {
  constructor(
    private readonly gitService: GitService,
    private readonly eslintRunner: EslintRunner,
    private readonly semgrepRunner: SemgrepRunner,
    private readonly gitleaksRunner: GitleaksRunner,
    private readonly jscpdRunner: JscpdRunner,
    private readonly jobStore: JobStore,
  ) {}

  // ─── Public API ────────────────────────────────────────────────────────────

  /**
   * Kicks off a background analysis and immediately returns a jobId.
   * The caller polls GET /analysis/jobs/:jobId for status + result.
   */
  startAnalysis(dto: RunAnalysisDto): AnalysisJob {
    const jobId = randomUUID();
    const job = this.jobStore.create(jobId);

    // Fire and forget — do NOT await this
    this._runInBackground(jobId, dto);

    return job;
  }

  getJob(jobId: string): AnalysisJob | undefined {
    return this.jobStore.get(jobId);
  }

  // ─── Background execution ──────────────────────────────────────────────────

  private async _runInBackground(
    jobId: string,
    dto: RunAnalysisDto,
  ): Promise<void> {
    let repoPath: string | null = null;

    try {
      // Step 1: clone
      this.jobStore.update(jobId, {
        status: 'cloning',
        step: 'Cloning repository…',
      });
      repoPath = await this.gitService.cloneRepository(dto.owner, dto.repo);

      // Step 2: run all tools in parallel
      this.jobStore.update(jobId, {
        status: 'running',
        step: 'Running ESLint, Semgrep, Gitleaks and JSCPD in parallel…',
      });

      const [eslint, security, secrets, duplication] = await Promise.all([
        this.eslintRunner.run(repoPath),
        this.semgrepRunner.run(repoPath),
        this.gitleaksRunner.run(repoPath),
        this.jscpdRunner.run(repoPath),
      ]);

      // Step 3: merge, sort, cap at 50 for DB storage
      const allIssues: AnalysisIssue[] = [
        ...eslint,
        ...security,
        ...secrets,
        ...duplication,
      ];

      const sortedIssues = sortIssues(allIssues);
      const top100 = sortedIssues.slice(0, 100);

      const healthScore = calculateHealthScore(allIssues);
      const healthGrade = getHealthGrade(healthScore);

      const result: AnalysisResponse = {
        repository: `${dto.owner}/${dto.repo}`,
        branch: 'main',
        analyzedAt: new Date(),
        summary: buildSummary(allIssues), // summary uses ALL issues for accurate counts
        health: {
          score: healthScore,
          grade: healthGrade,
        },

        issues: top100, // only top 50 returned / stored
      };

      this.jobStore.update(jobId, {
        status: 'completed',
        step: 'Analysis complete',
        result,
        completedAt: new Date(),
      });
    } catch (error: any) {
      this.jobStore.update(jobId, {
        status: 'failed',
        step: 'Analysis failed',
        error: error?.message ?? 'Unknown error',
        completedAt: new Date(),
      });
    } finally {
      if (repoPath) {
        await this.gitService.cleanupRepository(repoPath);
      }
    }
  }
}
