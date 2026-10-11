/**
 * Analyzes every repository in research/repos.csv under your account and
 * (optionally) runs the AI triage on each. Resumable: repos that already have
 * a Batch-4 report are skipped unless --reanalyze is passed.
 *
 *   npm run research:benchmark -- --user <github-username> [--triage] [--reanalyze] [--only owner/repo]
 */
import * as path from 'path';
import { Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AnalysisService } from '../../analysis/analysis.service';
import { RepositoriesService } from '../../repositories/repositories.service';
import { TriageService } from '../../ai/triage.service';
import { toCsv, writeFile } from '../csv.util';
import {
  createContext,
  findUser,
  loadRepos,
  OUTPUT_DIR,
  parseArgs,
  runCli,
} from './common';

const logger = new Logger('Benchmark');
const JOB_TIMEOUT_MS = 45 * 60 * 1000;

runCli('Benchmark', async () => {
  const args = parseArgs();
  const app = await createContext();
  const prisma = app.get(PrismaService);
  const analysis = app.get(AnalysisService, { strict: false });
  const repositories = app.get(RepositoriesService, { strict: false });
  const triage = app.get(TriageService, { strict: false });

  const user = await findUser(prisma, args.user);
  const repos = loadRepos(args.repos).filter(
    (r) => !args.only || r.key === args.only.toLowerCase(),
  );
  const rows: Record<string, unknown>[] = [];

  logger.log(
    `Benchmark: ${repos.length} repositories for ${user.username}${args.triage ? ' (+ AI triage)' : ''}`,
  );

  for (const [index, repo] of repos.entries()) {
    const tag = `[${index + 1}/${repos.length}] ${repo.key}`;
    try {
      const { repositoryId } = await repositories.addExternalRepo(
        user.id,
        repo.owner,
        repo.repo,
      );

      let report = await prisma.analysisReport.findFirst({
        where: { repositoryId },
        orderBy: { createdAt: 'desc' },
      });

      if (!report || report.impactTotal === null || args.reanalyze) {
        logger.log(`${tag}: analyzing…`);
        const job = await analysis.startAnalysis({
          owner: repo.owner,
          repo: repo.repo,
          repositoryId,
        });
        const started = Date.now();
        for (;;) {
          await new Promise((r) => setTimeout(r, 2000));
          const current = await analysis.getJob(job.id);
          if (current?.status === 'completed') break;
          if (current?.status === 'failed')
            throw new Error(current.error ?? 'analysis failed');
          if (Date.now() - started > JOB_TIMEOUT_MS)
            throw new Error('analysis timed out');
        }
        report = await prisma.analysisReport.findFirst({
          where: { repositoryId },
          orderBy: { createdAt: 'desc' },
        });
      } else {
        logger.log(
          `${tag}: already analyzed — skipping (use --reanalyze to redo)`,
        );
      }
      if (!report) throw new Error('no report was saved');

      if (args.triage) {
        logger.log(`${tag}: AI triage…`);
        await triage.triageReport(report.id);
      }

      const full = await prisma.analysisReport.findUniqueOrThrow({
        where: { id: report.id },
        include: { healthScore: true },
      });
      const verified = await prisma.issue.count({
        where: { reportId: full.id, aiVerdict: { not: null } },
      });

      rows.push({
        repo: repo.key,
        group: repo.group,
        commit: full.commitSha ?? '',
        score: full.healthScore?.score ?? '',
        grade: full.healthScore?.grade ?? '',
        legacyScore: full.legacyScore ?? '',
        adjustedScore: full.adjustedScore ?? '',
        linesOfCode: full.linesOfCode ?? '',
        totalIssues: full.totalIssues,
        critical: full.critical,
        high: full.high,
        medium: full.medium,
        low: full.low,
        security: full.securityCount,
        codeQuality: full.codeQualityCount,
        secrets: full.secretsCount,
        duplication: full.duplicationCount,
        durationMs: full.durationMs ?? '',
        ...Object.fromEntries(
          Object.entries(
            (full.toolDurationsMs as Record<string, number>) ?? {},
          ).map(([k, v]) => [`${k}Ms`, v]),
        ),
        aiVerified: verified,
        triageCalls: full.triageCalls ?? '',
        triageDurationMs: full.triageDurationMs ?? '',
      });
      logger.log(
        `${tag}: score ${full.healthScore?.score ?? '—'} (${full.healthScore?.grade ?? '—'}), ${full.totalIssues} issues`,
      );
    } catch (error: any) {
      logger.error(`${tag}: FAILED — ${error?.message ?? error}`);
      rows.push({
        repo: repo.key,
        group: repo.group,
        error: error?.message ?? String(error),
      });
    }

    // Save after every repo so progress is never lost
    writeFile(path.join(OUTPUT_DIR, 'benchmark.csv'), toCsv(normalise(rows)));
  }

  logger.log(`Done → research/output/benchmark.csv`);
  await app.close();
});

/** Same columns on every row (failed rows have fewer fields). */
function normalise(rows: Record<string, unknown>[]) {
  const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return rows.map((r) =>
    Object.fromEntries(columns.map((c) => [c, r[c] ?? ''])),
  );
}
