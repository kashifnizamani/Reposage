import { randomUUID } from 'crypto';
import { PrismaService } from '../src/prisma/prisma.service';
import { JobStore } from '../src/analysis/jobs/job.store';
import { RepositoriesService } from '../src/repositories/repositories.service';

// Use a dedicated disposable database. No fallback to the application's DATABASE_URL.
const suite = process.env.REPOSAGE_TEST_DATABASE_URL ? describe : describe.skip;
suite('PostgreSQL integration', () => {
  let prisma: PrismaService;
  let store: JobStore;
  let userId: string;
  let repoId: string;
  const jobIds: string[] = [];
  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.REPOSAGE_TEST_DATABASE_URL;
    prisma = new PrismaService();
    store = new JobStore(prisma);
    const user = await prisma.user.create({
      data: { githubId: randomUUID(), username: 'integration' },
    });
    userId = user.id;
    const repo = await prisma.repository.create({
      data: {
        githubRepoId: randomUUID(),
        ownerId: userId,
        fullName: 'a/b',
        name: 'b',
        language: 'JS',
        size: 1,
        stars: 0,
        forks: 0,
      },
    });
    repoId = repo.id;
  });
  afterAll(async () => {
    store.onModuleDestroy();
    await prisma.analysisJobRecord.deleteMany({
      where: { id: { in: jobIds } },
    });
    await prisma.issue.deleteMany({ where: { repositoryId: repoId } });
    await prisma.analysisReport.deleteMany({ where: { repositoryId: repoId } });
    await prisma.repository.delete({ where: { id: repoId } });
    await prisma.user.delete({ where: { id: userId } });
    await prisma.$disconnect();
  });
  it('preserves jobs across store instances and prevents two workers claiming one job', async () => {
    const id = randomUUID();
    jobIds.push(id);
    await store.create(id, { owner: 'a', repo: 'b', repositoryId: repoId });
    const second = new JobStore(prisma);
    try {
      expect((await second.get(id))?.status).toBe('pending');
      expect(
        (await Promise.all([store.claim(id), second.claim(id)])).filter(
          Boolean,
        ),
      ).toHaveLength(1);
      await expect(
        second.create(randomUUID(), {
          owner: 'a',
          repo: 'b',
          repositoryId: repoId,
        }),
      ).rejects.toMatchObject({ status: 409 });
      await store.update(id, { status: 'completed', completedAt: new Date() });
      expect((await second.get(id))?.status).toBe('completed');
    } finally {
      second.onModuleDestroy();
    }
  });
  it('lists findings from only the latest report', async () => {
    const data = {
      repositoryId: repoId,
      totalIssues: 1,
      critical: 0,
      high: 0,
      medium: 0,
      low: 1,
      securityCount: 0,
      codeQualityCount: 1,
      secretsCount: 0,
      duplicationCount: 0,
    };
    const old = await prisma.analysisReport.create({
      data: { ...data, createdAt: new Date('2026-01-01') },
    });
    const latest = await prisma.analysisReport.create({
      data: { ...data, createdAt: new Date('2026-01-02') },
    });
    for (const report of [old, latest])
      await prisma.issue.create({
        data: {
          repositoryId: repoId,
          reportId: report.id,
          tool: 'eslint',
          category: 'code_quality',
          severity: 'low',
          title: report.id,
          description: '',
          filePath: 'app.js',
        },
      });
    const result = await new RepositoriesService(prisma).getGlobalIssues(
      userId,
      {},
    );
    expect(result.total).toBe(1);
    expect(result.issues[0].title).toBe(latest.id);
  });
});
