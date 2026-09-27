import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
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
import { assignFingerprints } from './utils/fingerprint.util';
import { severityRank } from './utils/severity-rank.util';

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

/** Issues returned to the browser in the job result (guest + auth). */
const RESPONSE_ISSUE_LIMIT = 100;

/**
 * Issues saved to the DB per report (authenticated flow).
 * Was 100 — raised so the diff doesn't report issues as "resolved" just
 * because they dropped out of the top 100. Override with MAX_STORED_ISSUES.
 */
function maxStoredIssues(): number {
  return Math.max(
    RESPONSE_ISSUE_LIMIT,
    parseInt(process.env.MAX_STORED_ISSUES ?? '', 10) || 300,
  );
}

@Injectable()
export class AnalysisService {
  private readonly logger = new Logger(AnalysisService.name);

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
      const branch = await this.gitService.getCurrentBranch(repoPath);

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

      this.logger.log(
        `Tool results: ${JSON.stringify({
          eslint: eslint.length,
          semgrep: security.length,
          gitleaks: secrets.length,
          jscpd: duplication.length,
          linesOfCode,
        })}`,
      );

      const allIssues: AnalysisIssue[] = [
        ...eslint,
        ...security,
        ...secrets,
        ...duplication,
      ];

      const sortedIssues = sortIssues(allIssues);
      const responseIssues = sortedIssues.slice(0, RESPONSE_ISSUE_LIMIT);

      const healthScore = calculateHealthScore(allIssues, linesOfCode);
      const healthGrade = getHealthGrade(healthScore);

      const result: AnalysisResponse = {
        repository: `${dto.owner}/${dto.repo}`,
        branch,
        analyzedAt: new Date(),
        summary: buildSummary(allIssues), // summary uses ALL issues for accurate counts
        health: {
          score: healthScore,
          grade: healthGrade,
        },
        issues: responseIssues,
      };

      // Only persist if this is an authenticated analysis (repoId provided)
      if (dto.repositoryId) {
        const storedIssues = sortedIssues.slice(0, maxStoredIssues());

        // Fingerprints need the source files, so compute them while the
        // clone still exists.
        const fingerprints = assignFingerprints(repoPath, storedIssues);

        await this._persist(
          dto.repositoryId,
          result,
          storedIssues,
          fingerprints,
        );
      }

      this.jobStore.update(jobId, {
        status: 'completed',
        step: 'Analysis complete',
        result,
        completedAt: new Date(),
      });
    } catch (error: any) {
      this.logger.error(`Analysis ${jobId} failed: ${error?.message}`);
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

  /**
   * Saves report + issues + health score in ONE transaction, so a failure
   * half-way can never leave a report without its issues or score.
   */
  private async _persist(
    repositoryId: string,
    result: AnalysisResponse,
    issues: AnalysisIssue[],
    fingerprints: Map<AnalysisIssue, string>,
  ): Promise<void> {
    const summary = result.summary;
    const reportId = randomUUID();

    // Carry triage decisions (acknowledged / wont_fix / fixed) over to the
    // same issue in this new analysis, matched by fingerprint.
    const carriedStatus = await this._previousStatuses(repositoryId);

    await this.prisma.$transaction([
      // 1. The report
      this.prisma.analysisReport.create({
        data: {
          id: reportId,
          repositoryId,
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
      }),

      // 2. Its issues
      this.prisma.issue.createMany({
        data: issues.map((issue) => ({
          tool: issue.tool,
          category: issue.category,
          severity: issue.severity,
          severityRank: severityRank(issue.severity),
          fingerprint: fingerprints.get(issue) ?? null,
          ...(carriedStatus.get(fingerprints.get(issue) ?? '') ?? {}),
          title: issue.title,
          description: issue.description ?? '',
          filePath: issue.filePath ?? '',
          line: issue.line ?? null,
          column: issue.column ?? null,
          endLine: issue.endLine ?? null,
          relatedFile: issue.relatedFile ?? null,
          ruleId: issue.ruleId ?? null,
          repositoryId,
          reportId,
        })),
      }),

      // 3. Its health score, linked to the report
      this.prisma.healthScore.create({
        data: {
          repositoryId,
          reportId,
          score: result.health.score,
          grade: result.health.grade,
        },
      }),
    ]);
  }

  /**
   * Non-"open" statuses from the repository's latest report, keyed by fingerprint.
   * Returns an empty map for old reports that have no fingerprints.
   */
  private async _previousStatuses(repositoryId: string): Promise<
    Map<
      string,
      { status: string; statusNote: string | null; statusUpdatedAt: Date | null }
    >
  > {
    const map = new Map<
      string,
      { status: string; statusNote: string | null; statusUpdatedAt: Date | null }
    >();

    try {
      const previous = await this.prisma.analysisReport.findFirst({
        where: { repositoryId },
        orderBy: { createdAt: 'desc' },
        select: {
          issues: {
            where: { status: { not: 'open' }, fingerprint: { not: null } },
            select: {
              fingerprint: true,
              status: true,
              statusNote: true,
              statusUpdatedAt: true,
            },
          },
        },
      });

      for (const issue of previous?.issues ?? []) {
        // An issue marked "fixed" that shows up again is NOT fixed — reopen it.
        if (!issue.fingerprint || issue.status === 'fixed') continue;
        map.set(issue.fingerprint, {
          status: issue.status,
          statusNote: issue.statusNote,
          statusUpdatedAt: issue.statusUpdatedAt,
        });
      }
    } catch (error: any) {
      this.logger.warn(`Could not carry over issue statuses: ${error.message}`);
    }

    return map;
  }
}
