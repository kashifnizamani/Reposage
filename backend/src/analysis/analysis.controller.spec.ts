import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AnalysisController } from './analysis.controller';

describe('AnalysisController', () => {
  let analysisService: any;
  let prisma: any;
  let controller: AnalysisController;
  let triage: any;
  const job = { id: 'job-1', status: 'pending', step: 'Queued' };

  beforeEach(() => {
    analysisService = {
      startAnalysis: jest.fn().mockReturnValue(job),
      getJob: jest.fn(),
    };
    prisma = {
      repository: { findUnique: jest.fn() },
      analysisReport: { findUnique: jest.fn() },
    };
    triage = { startTriage: jest.fn().mockResolvedValue(true) };
    controller = new AnalysisController(
      analysisService,
      { summarizeAndStore: jest.fn().mockResolvedValue(undefined) } as any,
      { embedAndStore: jest.fn().mockResolvedValue(undefined) } as any,
      prisma,
      undefined,
      triage,
    );
  });

  it('guest: rejects non-GitHub URLs with 400', async () => {
    await expect(
      controller.startPublicAnalysis({ repoUrl: 'https://evil.com/a/b' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('guest: starts a job without a repositoryId (nothing is saved)', async () => {
    await controller.startPublicAnalysis({ repoUrl: 'https://github.com/a/b' });
    expect(analysisService.startAnalysis).toHaveBeenCalledWith({
      owner: 'a',
      repo: 'b',
    });
  });

  it('run: requires repositoryId', async () => {
    await expect(
      controller.startAnalysis(
        { owner: 'a', repo: 'b' },
        { user: { id: 'u1' } },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('run: SECURITY — refuses repositories the user does not own', async () => {
    prisma.repository.findUnique.mockResolvedValue({
      id: 'r1',
      ownerId: 'owner',
      fullName: 'a/b',
    });
    await expect(
      controller.startAnalysis(
        { owner: 'a', repo: 'b', repositoryId: 'r1' },
        { user: { id: 'attacker' } },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(analysisService.startAnalysis).not.toHaveBeenCalled();
  });

  it('run: trusts owner/repo from the database, not the request body', async () => {
    prisma.repository.findUnique.mockResolvedValue({
      id: 'r1',
      ownerId: 'u1',
      fullName: 'real/repo',
    });

    await controller.startAnalysis(
      { owner: 'fake', repo: 'other', repositoryId: 'r1' },
      { user: { id: 'u1' } },
    );

    expect(analysisService.startAnalysis).toHaveBeenCalledWith({
      owner: 'real',
      repo: 'repo',
      repositoryId: 'r1',
    });
  });

  it('job polling refuses unauthenticated access to authenticated jobs', async () => {
    analysisService.getJob.mockResolvedValue({ ...job, repositoryId: 'r1' });
    await expect(controller.getJob('job-1', {})).rejects.toMatchObject({
      status: 401,
    });
  });

  it('job polling refuses access to another user’s jobs', async () => {
    analysisService.getJob.mockResolvedValue({ ...job, repositoryId: 'r1' });
    prisma.repository.findUnique.mockResolvedValue({ ownerId: 'owner' });
    await expect(
      controller.getJob('job-1', { user: { id: 'other' } }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('guest jobs can still be polled without login', async () => {
    analysisService.getJob.mockResolvedValue(job);
    expect((await controller.getJob('job-1', {})).jobId).toBe('job-1');
  });

  it('summarize: SECURITY — refuses reports of other users', async () => {
    prisma.analysisReport.findUnique.mockResolvedValue({
      id: 'rep',
      repositoryId: 'r1',
      repository: { ownerId: 'owner' },
    });
    await expect(
      controller.summarize('rep', { user: { id: 'attacker' } }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('triage: starts for the owner, refuses other users', async () => {
    prisma.analysisReport.findUnique.mockResolvedValue({
      id: 'rep',
      repositoryId: 'r1',
      repository: { ownerId: 'u1' },
    });

    await expect(
      controller.triage('rep', { user: { id: 'u1' } }),
    ).resolves.toMatchObject({ message: 'Triage started' });
    await expect(
      controller.triage('rep', { user: { id: 'u2' } }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(triage.startTriage).toHaveBeenCalledTimes(1);
  });
});
