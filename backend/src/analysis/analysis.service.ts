import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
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
import { PrismaService } from 'src/prisma/prisma.service';
import { countLinesOfCode } from './utils/count-lines.util';

/**
 * Max analyses running at the same time (each one clones a repo and runs
 * 4 CLI tools). Override with MAX_CONCURRENT_ANALYSES in .env.
 * Read lazily so the value from .env is available (ConfigModule loads it at startup).
 */
function maxConcurrentAnalyses(): number {
  return Math.max(
    1,
    parseInt(process.env.MAX_CONCURRENT_ANALYSES ?? '', 10) || 3,
  );
}

@Injectable()
export class AnalysisService {
  constructor(
    private readonly gitService: GitService,
    private readonly eslintRunner: EslintRunner,
    private readonly semgrepRunner: SemgrepRunner,
    private readonly gitleaksRunner: GitleaksRunner,
    private readonly jscpdRunner: JscpdRunner,
    private readonly jobStore: JobStore,
    private readonly prisma: PrismaService,
  ) {}

  // ─── Public API ────────────────────────────────────────────────────────────

  /**
   * Kicks off a background analysis and immediately returns a jobId.
   * The caller polls GET /analysis/jobs/:jobId for status + result.
   */
  startAnalysis(dto: RunAnalysisDto): AnalysisJob {
    // Protects the server from being flooded (the guest endpoint is public).
    if (this.jobStore.countActive() >= maxConcurrentAnalyses()) {
      throw new HttpException(
        'The analyzer is busy right now. Please try again in a minute.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const jobId = randomUUID();
    const job = this.jobStore.create(jobId);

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
      this.jobStore.update(jobId, {
        status: 'cloning',
        step: 'Cloning repository…',
      });
      repoPath = await this.gitService.cloneRepository(dto.owner, dto.repo);

      this.jobStore.update(jobId, {
        status: 'running',
        step: 'Running ESLint, Semgrep, Gitleaks and JSCPD in parallel…',
      });

      const [eslint, security, secrets, duplication, linesOfCode] =
        await Promise.all([
          this.eslintRunner.run(repoPath),
          this.semgrepRunner.run(repoPath),
          this.gitleaksRunner.run(repoPath),
          this.jscpdRunner.run(repoPath),
          countLinesOfCode(repoPath),
        ]);

      console.log('Tool results:', {
        eslint: eslint.length,
        semgrep: security.length,
        gitleaks: secrets.length,
        jscpd: duplication.length,
        linesOfCode,
      });

      const allIssues: AnalysisIssue[] = [
        ...eslint,
        ...security,
        ...secrets,
        ...duplication,
      ];

      const sortedIssues = sortIssues(allIssues);
      const top100 = sortedIssues.slice(0, 100);

      const healthScore = calculateHealthScore(allIssues, linesOfCode);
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

        issues: top100, // only top 100 returned / stored
      };

      // Only persist if this is an authenticated analysis (repoId provided)
      if (dto.repositoryId) {
        const repoId = dto.repositoryId;
        const summary = result.summary;

        // 1. Create the AnalysisReport
        const report = await this.prisma.analysisReport.create({
          data: {
            repositoryId: dto.repositoryId,
            aiStatus: 'none',
            totalIssues: summary.totalIssues,
            critical: summary.bySeverity.critical,
            high: summary.bySeverity.high,
            medium: summary.bySeverity.medium,
            low: summary.bySeverity.low,
            securityCount: summary.byCategory.security,
            codeQualityCount: summary.byCategory.code_quality,
            secretsCount: summary.byCategory.secrets,
            duplicationCount: summary.byCategory.duplication,
          },
        });

        // 2. Bulk insert top 100 issues linked to this report
        await this.prisma.issue.createMany({
          data: top100.map((issue) => ({
            tool: issue.tool,
            category: issue.category,
            severity: issue.severity,
            title: issue.title,
            description: issue.description,
            filePath: issue.filePath,
            line: issue.line ?? null,
            column: issue.column ?? null,
            endLine: issue.endLine ?? null,
            relatedFile: issue.relatedFile ?? null,
            ruleId: issue.ruleId ?? null,
            repositoryId: repoId,
            reportId: report.id,
          })),
        });

        // 3. Save health score
        await this.prisma.healthScore.create({
          data: {
            repositoryId: dto.repositoryId,
            score: healthScore,
            grade: healthGrade,
          },
        });
      }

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
