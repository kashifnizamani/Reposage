import { ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  assertChatSessionOwner,
  assertIssueOwner,
  assertReportOwner,
  assertRepoOwner,
} from './ownership.util';

const prismaMock = (rows: {
  repository?: any;
  analysisReport?: any;
  issue?: any;
  chatSession?: any;
}) =>
  ({
    repository: { findUnique: jest.fn().mockResolvedValue(rows.repository ?? null) },
    analysisReport: { findUnique: jest.fn().mockResolvedValue(rows.analysisReport ?? null) },
    issue: { findUnique: jest.fn().mockResolvedValue(rows.issue ?? null) },
    chatSession: { findUnique: jest.fn().mockResolvedValue(rows.chatSession ?? null) },
  }) as any;

describe('ownership checks', () => {
  describe('assertRepoOwner', () => {
    it('returns the repo for its owner', async () => {
      const prisma = prismaMock({ repository: { id: 'r1', ownerId: 'u1', fullName: 'a/b' } });
      await expect(assertRepoOwner(prisma, 'r1', 'u1')).resolves.toMatchObject({ id: 'r1' });
    });

    it('403 for someone else', async () => {
      const prisma = prismaMock({ repository: { id: 'r1', ownerId: 'u1' } });
      await expect(assertRepoOwner(prisma, 'r1', 'attacker')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('404 when the repo does not exist', async () => {
      await expect(assertRepoOwner(prismaMock({}), 'nope', 'u1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  it('assertReportOwner checks the report’s repository owner', async () => {
    const prisma = prismaMock({
      analysisReport: { id: 'rep', repositoryId: 'r1', repository: { ownerId: 'u1' } },
    });
    await expect(assertReportOwner(prisma, 'rep', 'u1')).resolves.toMatchObject({
      repositoryId: 'r1',
    });
    await expect(assertReportOwner(prisma, 'rep', 'u2')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('assertIssueOwner checks the issue’s repository owner', async () => {
    const prisma = prismaMock({ issue: { id: 'i', repository: { ownerId: 'u1' } } });
    await expect(assertIssueOwner(prisma, 'i', 'u2')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('assertChatSessionOwner blocks reading other people’s chats', async () => {
    const prisma = prismaMock({ chatSession: { id: 's', userId: 'u1' } });
    await expect(assertChatSessionOwner(prisma, 's', 'u1')).resolves.toBeDefined();
    await expect(assertChatSessionOwner(prisma, 's', 'u2')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
