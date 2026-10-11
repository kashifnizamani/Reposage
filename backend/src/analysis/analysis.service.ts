import { toolVersions } from './utils/tool-versions.util';
import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { randomUUID } from 'crypto';

import { GitService } from './git/git.service';
import { EslintRunner } from './runners/eslint.runner';
import { SemgrepRunner } from './runners/semgrep.runner';
import { GitleaksRunner } from './runners/gitleaks.runner';
import { JscpdRunner } from './runners/jscpd.runner';
import { RuffRunner, RUFF_RULES } from './runners/ruff.runner';
import { codeQualityCoverage, detectLanguages } from './utils/languages.util';

import { AnalysisResponse } from './dto/analysis-response.dto';
import { AnalysisIssue } from './dto/analysis-issue.dto';

import { buildSummary } from './utils/summary.builder';
import { sortIssues } from './utils/sort.util';
import { RunAnalysisDto } from './dto/analysis-run.dto';
import { JobStore, AnalysisJob } from './jobs/job.store';
import {
  calculateHealthScore,
  calculateLegacyHealthScore,
  getHealthGrade,
  SCORING_VERSION,
  totalImpact,
} from './utils/health-score.util';
import { captureSnippets, CodeSnippet } from './utils/code-context.util';
import { PrismaService } from 'src/prisma/prisma.service';
import { countLinesOfCode } from './utils/count-lines.util';
import { assignFingerprints } from './utils/fingerprint.util';
import { sourceUrl } from './utils/source-url.util';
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
 * Issues saved per report, most severe first (counts and the score always use
 * ALL issues). Keeps pages, the database and the chatbot index fast on very
 * large repositories. Override with MAX_STORED_ISSUES.
 */
function maxStoredIssues(): number {
  return Math.max(
    RESPONSE_ISSUE_LIMIT,
    parseInt(process.env.MAX_STORED_ISSUES ?? '', 10) || 300,
  );
}

/** Extra measurements saved with each report (used by the research evaluation). */
interface ReportMetrics {
  impactTotal: number;
  legacyScore: number;
  durationMs: number;
  toolDurationsMs: Record<string, number>;
}

/** Runs a promise and records how long it took (ms) under `name`. */
async function timed<T>(
  name: string,
  durations: Record<string, number>,
  work: Promise<T>,
): Promise<T> {
  const start = Date.now();
  try {
    return await work;
  } finally {
    durations[name] = Date.now() - start;
  }
}

@Injectable()
export class AnalysisService implements OnModuleInit, OnModuleDestroy {
  private workerTimer?: NodeJS.Timeout;
  private readonly logger = new Logger(AnalysisService.name);

  constructor(
    private readonly gitService: GitService,
    private readonly eslintRunner: EslintRunner,
    private readonly semgrepRunner: SemgrepRunner,
    private readonly gitleaksRunner: GitleaksRunner,
    private readonly jscpdRunner: JscpdRunner,
    private readonly ruffRunner: RuffRunner,
    private readonly jobStore: JobStore,
    private readonly prisma: PrismaService,
  ) {}

  async onModuleInit() {
    await this.jobStore.purgeOld();
    this.workerTimer = setInterval(() => {
      void this.jobStore
        .pending()
        .then((jobs) =>
          Promise.all(
            jobs.map((job) => this._runInBackground(job.id, job.payload)),
          ),
        )
        .catch((error) => this.logger.error(error.message));
    }, 5000);
    this.workerTimer.unref?.();
  }
  onModuleDestroy() {
    if (this.workerTimer) clearInterval(this.workerTimer);
  }

  // ─── Public API ────────────────────────────────────────────────────────────

  /**
   * Kicks off a background analysis and immediately returns a jobId.
   * The caller polls GET /analysis/jobs/:jobId for status + result.
   */
  async startAnalysis(dto: RunAnalysisDto): Promise<AnalysisJob> {
    // Protects the server from being flooded (the guest endpoint is public).
    if ((await this.jobStore.countActive()) >= maxConcurrentAnalyses()) {
      throw new HttpException(
        'The analyzer is busy right now. Please try again in a minute.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (
      dto.repositoryId &&
      (await this.jobStore.hasActiveRepository(dto.repositoryId))
    ) {
      throw new HttpException(
        'This repository already has an analysis running',
        HttpStatus.CONFLICT,
      );
    }
    const jobId = randomUUID();
    const job = await this.jobStore.create(jobId, dto, maxConcurrentAnalyses());

    void this._runInBackground(jobId, dto).catch((error) =>
      this.logger.error(error.message),
    );

    return job;
  }

  getActiveJob(repositoryId: string) {
    return this.jobStore.latestActive(repositoryId);
  }

  getJob(jobId: string): Promise<AnalysisJob | undefined> {
    return this.jobStore.get(jobId);
  }

  // ─── Background execution ──────────────────────────────────────────────────

  private async _runInBackground(
    jobId: string,
    dto: RunAnalysisDto,
  ): Promise<void> {
    if (!(await this.jobStore.claim(jobId))) return;
    const heartbeat = setInterval(() => {
      void this.jobStore
        .heartbeat(jobId)
        .catch((error) => this.logger.error(error.message));
    }, 30_000);
    heartbeat.unref?.();
    let repoPath: string | null = null;

    try {
      await this.jobStore.update(jobId, {
        status: 'cloning',
        step: 'Cloning repository…',
      });
      repoPath = await this.gitService.cloneRepository(dto.owner, dto.repo);
      const branch = await this.gitService.getCurrentBranch(repoPath);
      const commitSha = await this.gitService.getCommitSha(repoPath);

      await this.jobStore.update(jobId, {
        status: 'running',
        step: 'Running quality, security, secret and duplication scans…',
      });

      const startedAt = Date.now();
      const toolDurationsMs: Record<string, number> = {};

      // Which languages does the repository contain? Ruff runs only when there
      // is Python code, so JavaScript-only projects never depend on Ruff.
      const languages = await detectLanguages(repoPath);
      const coverage = codeQualityCoverage(languages);
      const scanners = [
        { name: 'eslint', runner: this.eslintRunner },
        ...(languages['Python']
          ? [{ name: 'ruff', runner: this.ruffRunner }]
          : []),
        { name: 'semgrep', runner: this.semgrepRunner },
        { name: 'gitleaks', runner: this.gitleaksRunner },
        { name: 'jscpd', runner: this.jscpdRunner },
      ];
      const SCANNERS = scanners.map((scanner) => scanner.name);
      const outcomes = await Promise.allSettled(
        scanners.map(({ name, runner }) =>
          timed(name, toolDurationsMs, runner.run(repoPath!)),
        ),
      );
      // Line counting is best-effort: on very large repositories it stops at
      // its file limit and returns the lines counted so far.
      const linesOfCode = await timed(
        'loc',
        toolDurationsMs,
        countLinesOfCode(repoPath),
      ).catch(() => 0);

      // A failing scanner no longer throws away the others' results: the
      // analysis completes and is clearly marked as INCOMPLETE. Only when every
      // scanner fails is there nothing meaningful to report.
      const failedTools = outcomes.flatMap((outcome, i) =>
        outcome.status === 'rejected'
          ? [
              {
                tool: SCANNERS[i],
                reason: String(outcome.reason?.message ?? outcome.reason),
              },
            ]
          : [],
      );
      if (failedTools.length === SCANNERS.length) {
        throw new Error(
          `All scanners failed: ${failedTools.map((f) => `${f.tool}: ${f.reason}`).join('; ')}`,
        );
      }
      const resultOf = (name: string): AnalysisIssue[] => {
        const outcome = outcomes[SCANNERS.indexOf(name)];
        return outcome?.status === 'fulfilled' ? outcome.value : [];
      };
      const eslint = resultOf('eslint');
      const ruff = resultOf('ruff');
      const security = resultOf('semgrep');
      const secrets = resultOf('gitleaks');
      const duplication = resultOf('jscpd');
      this.logger.log(
        `Tool results: ${JSON.stringify({
          eslint: eslint.length,
          ruff: ruff.length,
          semgrep: security.length,
          gitleaks: secrets.length,
          jscpd: duplication.length,
          linesOfCode,
          failed: failedTools.map((f) => f.tool),
        })}`,
      );

      const allIssues: AnalysisIssue[] = [
        ...eslint,
        ...ruff,
        ...security,
        ...secrets,
        ...duplication,
      ];

      for (const issue of allIssues)
        issue.sourceUrl = sourceUrl(
          `${dto.owner}/${dto.repo}`,
          commitSha,
          issue.filePath,
          issue.line,
        );
      const sortedIssues = sortIssues(allIssues);
      const responseIssues = sortedIssues.slice(0, RESPONSE_ISSUE_LIMIT);

      // With no countable source lines the score treats the repository as
      // 1 KLOC (see health-score.util) and the limitation is reported.
      const healthScore = calculateHealthScore(allIssues, linesOfCode);
      const healthGrade = getHealthGrade(healthScore);

      const result: AnalysisResponse = {
        repository: `${dto.owner}/${dto.repo}`,
        branch,
        commitSha,
        linesOfCode,
        scoringVersion: SCORING_VERSION,
        scanMetadata: {
          versions: await toolVersions(),
          rulesets: {
            eslint: 'reposage-basic-v1',
            ruff: RUFF_RULES,
            semgrep: 'p/owasp-top-ten (registry)',
            gitleaks: 'bundled defaults',
            jscpd: 'min-lines=5,min-tokens=50',
          },
          complete: failedTools.length === 0,
          languages,
          codeQualityCoverage: coverage,
          failedTools,
          durationMs: Date.now() - startedAt,
          tools: SCANNERS.filter(
            (tool) => !failedTools.some((f) => f.tool === tool),
          ),
          limitations: [
            ...failedTools.map(
              (f) =>
                `${f.tool} could not run (${f.reason}); its category is missing from this score.`,
            ),
            ...(coverage.notChecked.length
              ? [
                  `Code quality (style and bug-prone patterns) is checked only for JavaScript/TypeScript and Python, not for ${coverage.notChecked
                    .map((l) => `${l.language} (${l.files} files)`)
                    .join(
                      ', ',
                    )}. Security, secrets and duplication are still checked.`,
                ]
              : []),
            ...(linesOfCode === 0
              ? [
                  'No supported source lines were counted; the score assumes a 1,000-line project.',
                ]
              : []),
            'Semgrep may partially parse unsupported syntax; affected files may have reduced coverage.',
            'ESLint (JavaScript/TypeScript) and Ruff (Python) use basic rulesets.',
            'Secret scanning covers the current snapshot, not historical commits.',
            'Line counting omits source files over 1 MB and is limited to 20,000 files.',
            'Score is a heuristic; source lines and scanner coverage differ.',
          ],
          categoryScores: Object.fromEntries(
            ['security', 'secrets', 'code_quality', 'duplication'].map(
              (category) => [
                category,
                calculateHealthScore(
                  allIssues.filter((issue) => issue.category === category),
                  linesOfCode,
                ),
              ],
            ),
          ),
        },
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

        // Fingerprints and code snippets need the source files, so compute
        // them while the clone still exists.
        const fingerprints = assignFingerprints(repoPath, storedIssues);
        const snippets = captureSnippets(repoPath, storedIssues);

        await this._persist(
          dto.repositoryId,
          result,
          storedIssues,
          fingerprints,
          snippets,
          {
            impactTotal: totalImpact(allIssues),
            legacyScore: calculateLegacyHealthScore(allIssues),
            durationMs: Date.now() - startedAt,
            toolDurationsMs,
          },
        );
      }

      await this.jobStore.update(jobId, {
        status: 'completed',
        step: failedTools.length
          ? `Analysis complete — incomplete scan (${failedTools.map((f) => f.tool).join(', ')} failed)`
          : 'Analysis complete',
        result,
        completedAt: new Date(),
      });
    } catch (error: any) {
      this.logger.error(`Analysis ${jobId} failed: ${error?.message}`);
      await this.jobStore.update(jobId, {
        status: 'failed',
        step: 'Analysis failed',
        error: error?.message ?? 'Unknown error',
        completedAt: new Date(),
      });
    } finally {
      clearInterval(heartbeat);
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
    snippets: Map<AnalysisIssue, CodeSnippet>,
    metrics: ReportMetrics,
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
          commitSha: result.commitSha,
          branch: result.branch,
          linesOfCode: result.linesOfCode,
          scoringVersion: result.scoringVersion,
          scanMetadata: result.scanMetadata,
          impactTotal: metrics.impactTotal,
          legacyScore: metrics.legacyScore,
          durationMs: metrics.durationMs,
          toolDurationsMs: metrics.toolDurationsMs,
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
          snippet: snippets.get(issue)?.snippet ?? null,
          snippetStartLine: snippets.get(issue)?.startLine ?? null,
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
      {
        status: string;
        statusNote: string | null;
        statusUpdatedAt: Date | null;
      }
    >
  > {
    const map = new Map<
      string,
      {
        status: string;
        statusNote: string | null;
        statusUpdatedAt: Date | null;
      }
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
