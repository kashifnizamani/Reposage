import { ForbiddenException } from '@nestjs/common';
import { RepositoriesController } from './repositories.controller';

describe('RepositoriesController', () => {
  let service: any;
  let prisma: any;
  let controller: RepositoriesController;
  const req = { user: { id: 'u1' } };
  let fixes: any;

  beforeEach(() => {
    service = {
      getReposByUserId: jest.fn().mockResolvedValue([]),
      getRepoHistory: jest.fn().mockResolvedValue([]),
      getRepositoryById: jest.fn().mockResolvedValue({}),
      updateIssueStatus: jest.fn().mockResolvedValue({}),
      getGlobalIssues: jest.fn().mockResolvedValue({}),
    };
    prisma = {
      repository: { findUnique: jest.fn() },
      issue: { findUnique: jest.fn() },
    };
    fixes = { getFix: jest.fn().mockResolvedValue({ summary: 'fix' }) };
    controller = new RepositoriesController(service, {} as any, prisma, fixes);
  });

  it('SECURITY: cannot list another user’s repositories', async () => {
    await expect(
      controller.getUserRepos({ userId: 'u2' }, req),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await controller.getUserRepos({ userId: 'u1' }, req);
    expect(service.getReposByUserId).toHaveBeenCalledWith('u1');
  });

  it('SECURITY: cannot read another user’s repository detail or history', async () => {
    prisma.repository.findUnique.mockResolvedValue({ id: 'r9', ownerId: 'u2' });
    await expect(
      controller.getRepository({ repoId: 'r9' }, req),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(controller.getRepoHistory('r9', req)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(service.getRepositoryById).not.toHaveBeenCalled();
  });

  it('SECURITY: cannot change the status of another user’s issue', async () => {
    prisma.issue.findUnique.mockResolvedValue({
      id: 'i',
      repository: { ownerId: 'u2' },
    });
    await expect(
      controller.updateIssueStatus('i', { status: 'fixed' }, req),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(service.updateIssueStatus).not.toHaveBeenCalled();
  });

  it('sanitises a bad page number to 1', async () => {
    await controller.getGlobalIssues(
      req,
      undefined,
      undefined,
      undefined,
      undefined,
      'abc',
    );
    expect(service.getGlobalIssues.mock.calls[0][1].page).toBe(1);
  });

  it('fix suggestion: only for your own issues, passes refresh through', async () => {
    prisma.issue.findUnique.mockResolvedValue({
      id: 'i',
      repository: { ownerId: 'u2' },
    });
    await expect(
      controller.getFixSuggestion('i', {}, req),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(fixes.getFix).not.toHaveBeenCalled();

    prisma.issue.findUnique.mockResolvedValue({
      id: 'i',
      repository: { ownerId: 'u1' },
    });
    await controller.getFixSuggestion('i', { refresh: true }, req);
    expect(fixes.getFix).toHaveBeenCalledWith('i', { refresh: true });
  });
});
