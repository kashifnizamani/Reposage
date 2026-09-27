import { HttpException } from '@nestjs/common';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { AnalysisService } from './analysis.service';
import { JobStore } from './jobs/job.store';

/** Waits until the background job reaches a final state. */
async function waitForJob(service: AnalysisService, jobId: string) {
  for (let i = 0; i < 200; i++) {
    const job = service.getJob(jobId);
    if (job && (job.status === 'completed' || job.status === 'failed')) return job;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('job did not finish');
}

describe('AnalysisService', () => {
  let repoDir: string;
  let store: JobStore;
  let prisma: any;
  let git: any;
  let runners: Record<string, { run: jest.Mock }>;
  let service: AnalysisService;

  beforeEach(() => {
    repoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'svc-'));
    fs.mkdirSync(path.join(repoDir, 'src'));
    fs.writeFileSync(path.join(repoDir, 'src', 'app.js'), 'eval(input);\nconst a = 1;\n');

    store = new JobStore();
    git = {
      cloneRepository: jest.fn().mockResolvedValue(repoDir),
      getCurrentBranch: jest.fn().mockResolvedValue('develop'),
      cleanupRepository: jest.fn().mockResolvedValue(undefined),
    };
    runners = {
      eslint: { run: jest.fn().mockResolvedValue([]) },
      semgrep: {
        run: jest.fn().mockResolvedValue([
          {
            id: '1', tool: 'semgrep', category: 'security', severity: 'high',
            title: 'no-eval', ruleId: 'no-eval', description: 'eval', filePath: 'src/app.js', line: 1,
          },
        ]),
      },
      gitleaks: { run: jest.fn().mockResolvedValue([]) },
      jscpd: { run: jest.fn().mockResolvedValue([]) },
    };
    prisma = {
      $transaction: jest.fn().mockResolvedValue([]),
      analysisReport: {
        create: jest.fn((x) => x),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      issue: { createMany: jest.fn((x) => x) },
      healthScore: { create: jest.fn((x) => x) },
    };

    service = new AnalysisService(
      git,
      runners.eslint as any,
      runners.semgrep as any,
      runners.gitleaks as any,
      runners.jscpd as any,
      store,
      prisma,
    );
  });

  afterEach(() => {
    store.onModuleDestroy();
    fs.rmSync(repoDir, { recursive: true, force: true });
    delete process.env.MAX_CONCURRENT_ANALYSES;
  });

  it('guest analysis: returns results, saves nothing, cleans up the clone', async () => {
    const job = service.startAnalysis({ owner: 'a', repo: 'b' });
    const done = await waitForJob(service, job.id);

    expect(done.status).toBe('completed');
    expect(done.result?.branch).toBe('develop');
    expect(done.result?.summary.totalIssues).toBe(1);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(git.cleanupRepository).toHaveBeenCalledWith(repoDir);
  });

  it('authenticated analysis: saves report, issues and linked score in ONE transaction', async () => {
    const job = service.startAnalysis({ owner: 'a', repo: 'b', repositoryId: 'r1' });
    await waitForJob(service, job.id);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);

    const reportData = prisma.analysisReport.create.mock.calls[0][0].data;
    const issuesData = prisma.issue.createMany.mock.calls[0][0].data;
    const scoreData = prisma.healthScore.create.mock.calls[0][0].data;

    expect(issuesData[0]).toMatchObject({
      severityRank: 1,
      reportId: reportData.id,
      fingerprint: expect.stringMatching(/^[0-9a-f]{40}$/),
    });
    expect(scoreData.reportId).toBe(reportData.id);
  });

  it('carries a "wont_fix" decision over to the same issue in the next analysis', async () => {
    // First run to learn the fingerprint
    const first = service.startAnalysis({ owner: 'a', repo: 'b', repositoryId: 'r1' });
    await waitForJob(service, first.id);
    const fp = prisma.issue.createMany.mock.calls[0][0].data[0].fingerprint;

    prisma.analysisReport.findFirst.mockResolvedValue({
      issues: [{ fingerprint: fp, status: 'wont_fix', statusNote: 'legacy', statusUpdatedAt: new Date() }],
    });

    const second = service.startAnalysis({ owner: 'a', repo: 'b', repositoryId: 'r1' });
    await waitForJob(service, second.id);

    const carried = prisma.issue.createMany.mock.calls[1][0].data[0];
    expect(carried).toMatchObject({ status: 'wont_fix', statusNote: 'legacy' });
  });

  it('marks the job failed (and still cleans up) when a step throws', async () => {
    git.getCurrentBranch.mockRejectedValue(new Error('boom'));
    const job = service.startAnalysis({ owner: 'a', repo: 'b' });
    const done = await waitForJob(service, job.id);

    expect(done.status).toBe('failed');
    expect(done.error).toBe('boom');
    expect(git.cleanupRepository).toHaveBeenCalled();
  });

  it('refuses new jobs with 429 when the concurrency limit is reached', () => {
    process.env.MAX_CONCURRENT_ANALYSES = '1';
    git.cloneRepository.mockReturnValue(new Promise(() => undefined)); // never finishes

    service.startAnalysis({ owner: 'a', repo: 'b' });

    let error: unknown;
    try {
      service.startAnalysis({ owner: 'a', repo: 'c' });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(429);
  });
});
