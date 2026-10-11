import { sourceUrl } from '../analysis/utils/source-url.util';
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { RepoResponseDto } from './dto/repo-response.dto';
import { RepoDetailDto } from './dto/repo-detail.dto';
import axios from 'axios';

/** Identity of an issue for the diff: fingerprint when available, else the old rule:file:line key. */
type DiffIssue = {
  id: string;
  title: string;
  severity: string;
  category: string;
  filePath: string;
  line: number | null;
  ruleId: string | null;
  fingerprint: string | null;
};

function legacyKey(i: DiffIssue): string {
  return `${i.ruleId}:${i.filePath}:${i.line}`;
}

@Injectable()
export class RepositoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async getRepositoryById(repoId: string): Promise<RepoDetailDto> {
    const repo = await this.prisma.repository.findUnique({
      where: { id: repoId },
      include: {
        owner: { select: { username: true } },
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
              // severityRank: 0 = critical … 3 = low (real severity order)
              orderBy: [{ severityRank: 'asc' }, { filePath: 'asc' }],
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
            embeddingStatus: latestReport.embeddingStatus,
            triageStatus: latestReport.triageStatus,
            triageError: latestReport.triageError,
            adjustedScore: latestReport.adjustedScore,
            commitSha: latestReport.commitSha,
            branch: latestReport.branch,
            linesOfCode: latestReport.linesOfCode,
            scanMetadata: latestReport.scanMetadata,
            scoringVersion: latestReport.scoringVersion,
            aiSummary: latestReport.aiSummary
              ? {
                  executiveSummary: latestReport.aiSummary.executiveSummary,
                  topPriorities: latestReport.aiSummary
                    .topPriorities as string[],
                  quickWins: latestReport.aiSummary.quickWins as string[],
                }
              : null,
            issues: latestReport.issues.map((issue) => ({
              ...issue,
              sourceUrl: sourceUrl(
                repo.fullName,
                latestReport.commitSha,
                issue.filePath,
                issue.line,
              ),
            })),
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
    // Fetch metadata first so we have the real GitHub repo ID
    let repoMeta: any;
    try {
      const res = await axios.get(
        `https://api.github.com/repos/${owner}/${repo}`,
        { headers: { Accept: 'application/vnd.github+json' }, timeout: 15_000 },
      );
      repoMeta = res.data;
    } catch {
      throw new NotFoundException(
        `Repository ${owner}/${repo} not found on GitHub`,
      );
    }

    const githubRepoId = String(repoMeta.id);

    // Check by the actual githubRepoId that will be used
    const existing = await this.prisma.repository.findUnique({
      where: { githubRepoId_ownerId: { githubRepoId, ownerId: userId } },
    });

    if (existing) {
      return { repositoryId: existing.id, isNew: false };
    }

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

  async getDashboardStats(userId: string): Promise<any> {
    const repos = await this.prisma.repository.findMany({
      where: { ownerId: userId },
      include: {
        scores: { orderBy: { calculatedAt: 'desc' }, take: 1 },
        reports: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });

    const analyzed = repos.filter((r) => r.scores.length > 0);
    const avgHealthScore =
      analyzed.length > 0
        ? analyzed.reduce((sum, r) => sum + r.scores[0].score, 0) /
          analyzed.length
        : null;

    const totalIssues = repos.reduce(
      (sum, r) => sum + (r.reports[0]?.totalIssues ?? 0),
      0,
    );
    const criticalIssues = repos.reduce(
      (sum, r) => sum + (r.reports[0]?.critical ?? 0),
      0,
    );

    // Health distribution
    const healthDistribution = {
      healthy: analyzed.filter((r) => r.scores[0].score >= 75).length,
      fair: analyzed.filter(
        (r) => r.scores[0].score >= 50 && r.scores[0].score < 75,
      ).length,
      poor: analyzed.filter((r) => r.scores[0].score < 50).length,
      unanalyzed: repos.length - analyzed.length,
    };

    // Total issues by category across all repos
    const totalByCategory = {
      security: repos.reduce(
        (sum, r) => sum + (r.reports[0]?.securityCount ?? 0),
        0,
      ),
      codeQuality: repos.reduce(
        (sum, r) => sum + (r.reports[0]?.codeQualityCount ?? 0),
        0,
      ),
      secrets: repos.reduce(
        (sum, r) => sum + (r.reports[0]?.secretsCount ?? 0),
        0,
      ),
      duplication: repos.reduce(
        (sum, r) => sum + (r.reports[0]?.duplicationCount ?? 0),
        0,
      ),
    };

    const needsAttention = repos
      .filter((r) => r.scores.length > 0 && r.scores[0].score < 60)
      .sort((a, b) => a.scores[0].score - b.scores[0].score)
      .slice(0, 5)
      .map((r) => ({
        id: r.id,
        name: r.name,
        fullName: r.fullName,
        healthScore: Math.round(r.scores[0].score),
        totalIssues: r.reports[0]?.totalIssues ?? 0,
        language: r.language ?? '',
      }));

    // Each report now carries its own score (fallback: repo's latest score for old rows)
    const recentReports = await this.prisma.analysisReport.findMany({
      where: { repository: { ownerId: userId } },
      orderBy: { createdAt: 'desc' },
      take: 6,
      include: {
        healthScore: true,
        repository: {
          include: { scores: { orderBy: { calculatedAt: 'desc' }, take: 1 } },
        },
      },
    });

    const recentActivity = recentReports.map((r) => {
      const score = r.healthScore?.score ?? r.repository.scores[0]?.score;
      return {
        id: r.id,
        repoId: r.repositoryId,
        repoName: r.repository.name,
        repoFullName: r.repository.fullName,
        totalIssues: r.totalIssues,
        critical: r.critical,
        healthScore: score != null ? Math.round(score) : null,
        createdAt: r.createdAt,
      };
    });

    return {
      totalRepos: repos.length,
      analyzedRepos: analyzed.length,
      avgHealthScore:
        avgHealthScore != null ? Math.round(avgHealthScore) : null,
      totalIssues,
      criticalIssues,
      healthDistribution,
      totalByCategory,
      needsAttention,
      recentActivity,
    };
  }

  async exportReport(repoId: string, reportId: string) {
    const report = await this.prisma.analysisReport.findFirst({
      where: { id: reportId, repositoryId: repoId },
      include: {
        repository: { select: { fullName: true } },
        healthScore: true,
        aiSummary: true,
        issues: { orderBy: [{ severityRank: 'asc' }, { filePath: 'asc' }] },
      },
    });
    if (!report) throw new NotFoundException('Report not found');
    return {
      ...report,
      exportedAt: new Date(),
      issues: report.issues.map((issue) => ({
        ...issue,
        sourceUrl: sourceUrl(
          report.repository.fullName,
          report.commitSha,
          issue.filePath,
          issue.line,
        ),
      })),
    };
  }

  async getRepoHistory(repoId: string): Promise<any[]> {
    const reports = await this.prisma.analysisReport.findMany({
      where: { repositoryId: repoId },
      orderBy: { createdAt: 'asc' },
      include: { healthScore: true },
    });

    // Fallback for old rows the migration couldn't link:
    // unlinked scores in time order, paired with unlinked reports in time order.
    const unlinkedScores = await this.prisma.healthScore.findMany({
      where: { repositoryId: repoId, reportId: null },
      orderBy: { calculatedAt: 'asc' },
    });
    let fallbackIndex = 0;

    return reports.map((report) => {
      const score =
        report.healthScore ?? unlinkedScores[fallbackIndex++] ?? null;

      return {
        id: report.id,
        createdAt: report.createdAt,
        totalIssues: report.totalIssues,
        critical: report.critical,
        high: report.high,
        medium: report.medium,
        low: report.low,
        securityCount: report.securityCount,
        codeQualityCount: report.codeQualityCount,
        secretsCount: report.secretsCount,
        duplicationCount: report.duplicationCount,
        aiStatus: report.aiStatus,
        commitSha: report.commitSha,
        branch: report.branch,
        linesOfCode: report.linesOfCode,
        healthScore: score?.score ?? null,
        grade: score?.grade ?? null,
      };
    });
  }

  async getGlobalIssues(
    userId: string,
    filters: {
      repoId?: string;
      severity?: string;
      category?: string;
      tool?: string;
      page?: number;
      limit?: number;
    },
  ): Promise<{
    issues: any[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 50;
    const skip = (page - 1) * limit;

    const latestReports = await this.prisma.analysisReport.findMany({
      where: {
        repository: { ownerId: userId },
        ...(filters.repoId ? { repositoryId: filters.repoId } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      distinct: ['repositoryId'],
      select: { id: true },
    });
    const where: any = {
      repository: { ownerId: userId },
      reportId: { in: latestReports.map((report) => report.id) },
    };

    if (filters.repoId) where.repositoryId = filters.repoId;
    if (filters.severity) where.severity = filters.severity;
    if (filters.category) where.category = filters.category;
    if (filters.tool) where.tool = filters.tool;

    const [issues, total] = await Promise.all([
      this.prisma.issue.findMany({
        where,
        // Real severity order (critical → low), then stable ordering
        orderBy: [{ severityRank: 'asc' }, { filePath: 'asc' }, { id: 'asc' }],
        skip,
        take: limit,
        include: {
          repository: {
            select: { id: true, name: true, fullName: true, language: true },
          },
        },
      }),
      this.prisma.issue.count({ where }),
    ]);

    return {
      issues: issues.map((issue) => ({
        id: issue.id,
        tool: issue.tool,
        category: issue.category,
        severity: issue.severity,
        title: issue.title,
        description: issue.description,
        filePath: issue.filePath,
        line: issue.line,
        column: issue.column,
        endLine: issue.endLine,
        relatedFile: issue.relatedFile,
        status: issue.status,
        statusNote: issue.statusNote,
        statusUpdatedAt: issue.statusUpdatedAt,
        ruleId: issue.ruleId,
        repositoryId: issue.repositoryId,
        repositoryName: issue.repository.name,
        repositoryFullName: issue.repository.fullName,
        repositoryLanguage: issue.repository.language,
      })),
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }

  async updateIssueStatus(
    issueId: string,
    status: string,
    note?: string,
  ): Promise<any> {
    return this.prisma.issue.update({
      where: { id: issueId },
      data: {
        status,
        statusNote: note ?? null,
        statusUpdatedAt: new Date(),
      },
    });
  }

  async getAnalysisDiff(repoId: string): Promise<any> {
    const issueSelect = {
      id: true,
      title: true,
      severity: true,
      category: true,
      filePath: true,
      line: true,
      ruleId: true,
      fingerprint: true,
    } as const;

    // Last two reports, each with its own linked score
    const reports = await this.prisma.analysisReport.findMany({
      where: { repositoryId: repoId },
      orderBy: { createdAt: 'desc' },
      take: 2,
      include: {
        healthScore: true,
        issues: {
          select: issueSelect,
          orderBy: [{ severityRank: 'asc' }, { filePath: 'asc' }],
        },
      },
    });

    if (reports.length < 2) return null;

    const [latest, previous] = reports;
    // Legacy reports may have silently truncated their stored findings.
    if (
      latest.issues.length !== latest.totalIssues ||
      previous.issues.length !== previous.totalIssues
    ) {
      return null;
    }

    // Scores: use the linked score; fall back to the old "latest two scores" logic
    let latestScore = latest.healthScore?.score ?? null;
    let previousScore = previous.healthScore?.score ?? null;

    if (latestScore === null || previousScore === null) {
      const scores = await this.prisma.healthScore.findMany({
        where: { repositoryId: repoId },
        orderBy: { calculatedAt: 'desc' },
        take: 2,
      });
      latestScore = latestScore ?? scores[0]?.score ?? null;
      previousScore = previousScore ?? scores[1]?.score ?? null;
    }

    // Fingerprints survive line shifts. Use them only when BOTH reports have
    // them (reports created before this update don't).
    const useFingerprints =
      latest.issues.every((i) => i.fingerprint) &&
      previous.issues.every((i) => i.fingerprint);

    const keyOf = (i: DiffIssue) =>
      useFingerprints ? (i.fingerprint as string) : legacyKey(i);

    const prevKeys = new Set(previous.issues.map(keyOf));
    const latestKeys = new Set(latest.issues.map(keyOf));

    const newIssues = latest.issues.filter((i) => !prevKeys.has(keyOf(i)));
    const resolvedIssues = previous.issues.filter(
      (i) => !latestKeys.has(keyOf(i)),
    );

    const toDto = (i: DiffIssue) => ({
      id: i.id,
      title: i.title,
      severity: i.severity,
      category: i.category,
      filePath: i.filePath,
      line: i.line,
    });

    return {
      scoreDelta:
        latestScore !== null && previousScore !== null
          ? Math.round(latestScore - previousScore)
          : null,
      latestScore: latestScore !== null ? Math.round(latestScore) : null,
      previousScore: previousScore !== null ? Math.round(previousScore) : null,
      totalIssuesDelta: latest.totalIssues - previous.totalIssues,
      newIssuesCount: newIssues.length,
      resolvedIssuesCount: resolvedIssues.length,
      newIssues: newIssues.slice(0, 10).map(toDto),
      resolvedIssues: resolvedIssues.slice(0, 10).map(toDto),
      previousAnalyzedAt: previous.createdAt,
      latestAnalyzedAt: latest.createdAt,
      matchedBy: useFingerprints ? 'fingerprint' : 'line',
    };
  }
}
