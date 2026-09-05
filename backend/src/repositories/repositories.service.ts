import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { RepoResponseDto } from './dto/repo-response.dto';
import { RepoDetailDto } from './dto/repo-detail.dto';
import axios from 'axios';

@Injectable()
export class RepositoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async getRepositoryById(repoId: string): Promise<RepoDetailDto> {
    const repo = await this.prisma.repository.findUnique({
      where: { id: repoId },
      include: {
        owner: true,
        scores: {
          orderBy: { calculatedAt: 'desc' },
          take: 1,
        },
        reports: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: {
            aiSummary: true,
            issues: {
              orderBy: [
                { severity: 'asc' }, // critical first (alphabetical trick won't work — handled below)
              ],
            },
          },
        },
      },
    });

    if (!repo) {
      throw new NotFoundException(`Repository with id ${repoId} not found`);
    }

    const latestScore = repo.scores[0] ?? null;
    const latestReport = repo.reports[0] ?? null;

    // Sort issues by severity: critical > high > medium > low
    const severityOrder: Record<string, number> = {
      critical: 0,
      high: 1,
      medium: 2,
      low: 3,
    };

    const sortedIssues = latestReport
      ? [...latestReport.issues].sort(
          (a, b) =>
            (severityOrder[a.severity] ?? 9) - (severityOrder[b.severity] ?? 9),
        )
      : [];

    return {
      id: repo.id,
      name: repo.name,
      fullName: repo.fullName,
      language: repo.language,
      stars: repo.stars,
      forks: repo.forks,
      size: repo.size,
      isExternal: repo.isExternal,
      owner: repo.owner.username,
      healthScore: latestScore?.score ?? null,
      lastAnalyzed: latestScore?.calculatedAt ?? null,
      latestReport: latestReport
        ? {
            id: latestReport.id,
            createdAt: latestReport.createdAt,
            totalIssues: latestReport.totalIssues,
            critical: latestReport.critical,
            high: latestReport.high,
            medium: latestReport.medium,
            low: latestReport.low,
            securityCount: latestReport.securityCount,
            codeQualityCount: latestReport.codeQualityCount,
            secretsCount: latestReport.secretsCount,
            duplicationCount: latestReport.duplicationCount,
            aiStatus: latestReport.aiStatus,
            aiSummary: latestReport.aiSummary
              ? {
                  executiveSummary: latestReport.aiSummary.executiveSummary,
                  topPriorities: latestReport.aiSummary
                    .topPriorities as string[],
                  quickWins: latestReport.aiSummary.quickWins as string[],
                }
              : null,
            issues: sortedIssues,
          }
        : null,
    };
  }

  async getReposByUserId(userId: string): Promise<RepoResponseDto[]> {
    return this.prisma.repository.findMany({
      where: { ownerId: userId },
      select: {
        id: true,
        name: true,
        fullName: true,
        language: true,
        stars: true,
        forks: true,
        size: true,
      },
    });
  }

  async addExternalRepo(
    userId: string,
    owner: string,
    repo: string,
  ): Promise<{ repositoryId: string; isNew: boolean }> {
    const fullName = `${owner}/${repo}`;

    // Check if this user already has this repo tracked
    const existing = await this.prisma.repository.findFirst({
      where: { fullName, ownerId: userId },
    });

    if (existing) {
      return { repositoryId: existing.id, isNew: false };
    }

    // Fetch metadata from GitHub public API — no auth needed for public repos
    let repoMeta: any;
    try {
      const res = await axios.get(
        `https://api.github.com/repos/${owner}/${repo}`,
        { headers: { Accept: 'application/vnd.github+json' } },
      );
      repoMeta = res.data;
    } catch {
      throw new NotFoundException(`Repository ${fullName} not found on GitHub`);
    }

    // Use a synthetic githubRepoId scoped to this user to avoid unique constraint conflicts
    // (same repo can be added by multiple users)
    const githubRepoId = `${repoMeta.id}-${userId}`;

    const created = await this.prisma.repository.create({
      data: {
        githubRepoId,
        name: repoMeta.name,
        fullName: repoMeta.full_name,
        language: repoMeta.language ?? '',
        stars: repoMeta.stargazers_count,
        forks: repoMeta.forks_count,
        size: repoMeta.size,
        isExternal: true,
        ownerId: userId,
      },
    });

    return { repositoryId: created.id, isNew: true };
  }
}
