import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { RepoResponseDto } from './dto/repo-response.dto';
import { RepoDetailDto } from './dto/repo-detail.dto';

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
}
