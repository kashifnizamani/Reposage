import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AnalysisController } from './analysis.controller';

describe('AnalysisController', () => {
  let analysisService: any;
  let prisma: any;
  let controller: AnalysisController;
  const job = { id: 'job-1', status: 'pending', step: 'Queued' };

  beforeEach(() => {
    analysisService = { startAnalysis: jest.fn().mockReturnValue(job), getJob: jest.fn() };
    prisma = { repository: { findUnique: jest.fn() }, analysisReport: { findUnique: jest.fn() } };
    controller = new AnalysisController(
      analysisService,
      { summarizeAndStore: jest.fn().mockResolvedValue(undefined) } as any,
      { embedAndStore: jest.fn().mockResolvedValue(undefined) } as any,
      prisma,
    );
  });

  it('guest: rejects non-GitHub URLs with 400', () => {
    expect(() => controller.startPublicAnalysis({ repoUrl: 'https://evil.com/a/b' })).toThrow(
      BadRequestException,
    );
  });

  it('guest: starts a job without a repositoryId (nothing is saved)', () => {
    controller.startPublicAnalysis({ repoUrl: 'https://github.com/a/b' });
    expect(analysisService.startAnalysis).toHaveBeenCalledWith({ owner: 'a', repo: 'b' });
  });

  it('run: requires repositoryId', async () => {
    await expect(
      controller.startAnalysis({ owner: 'a', repo: 'b' }, { user: { id: 'u1' } }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('run: SECURITY — refuses repositories the user does not own', async () => {
    prisma.repository.findUnique.mockResolvedValue({ id: 'r1', ownerId: 'owner', fullName: 'a/b' });
    await expect(
      controller.startAnalysis({ owner: 'a', repo: 'b', repositoryId: 'r1' }, { user: { id: 'attacker' } }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(analysisService.startAnalysis).not.toHaveBeenCalled();
  });

  it('run: trusts owner/repo from the database, not the request body', async () => {
    prisma.repository.findUnique.mockResolvedValue({ id: 'r1', ownerId: 'u1', fullName: 'real/repo' });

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

  it('summarize: SECURITY — refuses reports of other users', async () => {
    prisma.analysisReport.findUnique.mockResolvedValue({
      id: 'rep', repositoryId: 'r1', repository: { ownerId: 'owner' },
    });
    await expect(controller.summarize('rep', { user: { id: 'attacker' } })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
