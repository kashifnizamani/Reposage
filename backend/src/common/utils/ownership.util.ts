import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

/**
 * Ownership checks shared by controllers.
 *
 * - Missing record  -> 404
 * - Not the owner   -> 403
 *
 * 403 is used on purpose instead of 401: the frontend's axios interceptor
 * logs the user out on 401, and a user who is simply not allowed to see
 * something should not be logged out.
 */

export async function assertRepoOwner(
  prisma: PrismaService,
  repoId: string,
  userId: string,
) {
  const repo = await prisma.repository.findUnique({
    where: { id: repoId },
    select: { id: true, ownerId: true, name: true, fullName: true },
  });

  if (!repo) {
    throw new NotFoundException(`Repository with id ${repoId} not found`);
  }
  if (repo.ownerId !== userId) {
    throw new ForbiddenException('You do not have access to this repository');
  }

  return repo;
}

export async function assertReportOwner(
  prisma: PrismaService,
  reportId: string,
  userId: string,
) {
  const report = await prisma.analysisReport.findUnique({
    where: { id: reportId },
    select: {
      id: true,
      repositoryId: true,
      repository: { select: { ownerId: true } },
    },
  });

  if (!report) {
    throw new NotFoundException(`Report with id ${reportId} not found`);
  }
  if (report.repository.ownerId !== userId) {
    throw new ForbiddenException('You do not have access to this report');
  }

  return report;
}

export async function assertIssueOwner(
  prisma: PrismaService,
  issueId: string,
  userId: string,
) {
  const issue = await prisma.issue.findUnique({
    where: { id: issueId },
    select: {
      id: true,
      repositoryId: true,
      repository: { select: { ownerId: true } },
    },
  });

  if (!issue) {
    throw new NotFoundException(`Issue with id ${issueId} not found`);
  }
  if (issue.repository.ownerId !== userId) {
    throw new ForbiddenException('You do not have access to this issue');
  }

  return issue;
}

export async function assertChatSessionOwner(
  prisma: PrismaService,
  sessionId: string,
  userId: string,
) {
  const session = await prisma.chatSession.findUnique({
    where: { id: sessionId },
    select: { id: true, userId: true },
  });

  if (!session) {
    throw new NotFoundException(`Chat session with id ${sessionId} not found`);
  }
  if (session.userId !== userId) {
    throw new ForbiddenException('You do not have access to this chat session');
  }

  return session;
}
