import { sourceUrl } from '../analysis/utils/source-url.util';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import { withGeminiRetry } from './gemini-errors.util';
import { PrismaService } from 'src/prisma/prisma.service';

/** Max issue chunks embedded per report (keeps Gemini usage bounded). */
const MAX_EMBEDDED_ISSUES = 100;

@Injectable()
export class EmbeddingService {
  private readonly logger = new Logger(EmbeddingService.name);
  private readonly genAI: GoogleGenAI;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    this.genAI = new GoogleGenAI({
      apiKey: this.config.getOrThrow<string>('GEMINI_API_KEY'),
    });
  }

  async embedAndStore(reportId: string, repositoryId: string): Promise<void> {
    const report = await this.prisma.analysisReport.findUniqueOrThrow({
      where: { id: reportId },
      include: {
        // Index the most important issues; structured retrieval covers all findings.
        issues: {
          orderBy: [{ severityRank: 'asc' }, { filePath: 'asc' }],
          take: MAX_EMBEDDED_ISSUES,
        },
        aiSummary: true,
        repository: { select: { fullName: true } },
      },
    });

    const chunks: {
      type: string;
      content: string;
      metadata: object;
    }[] = [];

    // 1. Stats chunk
    chunks.push({
      type: 'stats',
      content: `REPOSITORY STATS: ${report.totalIssues} total issues. Critical: ${report.critical}, High: ${report.high}, Medium: ${report.medium}, Low: ${report.low}. Security: ${report.securityCount}, Code Quality: ${report.codeQualityCount}, Secrets: ${report.secretsCount}, Duplication: ${report.duplicationCount}. Indexed issue details: ${report.issues.length} of ${report.totalIssues}; counts cover all findings.`,
      metadata: {
        reportId,
        commitSha: report.commitSha,
        analyzedAt: report.createdAt,
      },
    });

    // 2. AI summary chunk
    if (report.aiSummary) {
      const s = report.aiSummary as any;

      chunks.push({
        type: 'summary',
        content: `EXECUTIVE SUMMARY: ${s.executiveSummary}
TOP PRIORITIES: ${(s.topPriorities as string[]).join(', ')}
QUICK WINS: ${(s.quickWins as string[]).join(', ')}`,
        metadata: {
          reportId,
          commitSha: report.commitSha,
          analyzedAt: report.createdAt,
        },
      });
    }

    // 3. One chunk per issue
    for (const issue of report.issues) {
      chunks.push({
        type: 'issue',
        content: `[${issue.severity.toUpperCase()}] [${issue.category}] ${issue.title} in ${issue.filePath}${issue.line ? ` line ${issue.line}` : ''}. ${issue.description}`,
        metadata: {
          issueId: issue.id,
          severity: issue.severity,
          category: issue.category,
          filePath: issue.filePath,
          line: issue.line,
          tool: issue.tool,
          reportId,
          commitSha: report.commitSha,
          sourceUrl: sourceUrl(
            report.repository.fullName,
            report.commitSha,
            issue.filePath,
            issue.line,
          ),
        },
      });
    }

    // Gemini embedding model
    const embeddingModel = 'gemini-embedding-001';

    // PostgreSQL uses vector(768), so request 768-dimensional embeddings.
    const embeddingDimensions = 768;

    const vectors: number[][] = [];

    // One request embeds multiple independent texts, rather than issuing a
    // separate request per chunk. Keep batches sequential to avoid bursts.
    const batchSize = 20;

    for (let i = 0; i < chunks.length; i += batchSize) {
      const batch = chunks.slice(i, i + batchSize);
      const result = await withGeminiRetry(
        () =>
          this.genAI.models.embedContent({
            model: embeddingModel,
            contents: batch.map((chunk) => chunk.content),
            config: { outputDimensionality: embeddingDimensions },
          }),
        {
          label: 'embedding batch',
          attempts: 5,
          maxWaitMs: 60_000,
          logger: this.logger,
        },
      );
      if (result.embeddings?.length !== batch.length) {
        throw new Error(
          `Invalid embedding count. Expected ${batch.length}, got ${result.embeddings?.length ?? 0}`,
        );
      }
      const embedResults = result.embeddings.map((embedding) => {
        const values = embedding.values;
        if (
          !values ||
          values.length !== embeddingDimensions ||
          !values.every(Number.isFinite)
        ) {
          throw new Error(
            `Invalid embedding dimensions or values. Expected ${embeddingDimensions} finite values`,
          );
        }
        return values;
      });

      vectors.push(...embedResults);

      this.logger.log(
        `Embedded batch ${Math.floor(i / batchSize) + 1} (${batch.length} chunks)`,
      );
    }

    // Publish the complete set atomically. API failures never delete a working set.
    await this.prisma.$transaction(
      async (tx) => {
        await tx.repoEmbedding.deleteMany({ where: { reportId } });
        for (let i = 0; i < chunks.length; i++) {
          const chunk = chunks[i];
          const vector = `[${vectors[i].join(',')}]`;
          await tx.$executeRaw`
          INSERT INTO "RepoEmbedding" (id, "createdAt", "repositoryId", "reportId", "chunkType", content, metadata, embedding)
          VALUES (gen_random_uuid(), now(), ${repositoryId}, ${reportId}, ${chunk.type}, ${chunk.content}, ${JSON.stringify(chunk.metadata)}::jsonb, ${vector}::vector)
        `;
        }
        await tx.analysisReport.update({
          where: { id: reportId },
          data: { embeddingStatus: 'ready' },
        });
      },
      { timeout: 30_000 },
    );

    this.logger.log(`Embedded ${chunks.length} chunks for report ${reportId}`);
  }

  /**
   * The latest report is usable only once its complete index is published.
   * Never fall back to a previously embedded analysis.
   */
  async latestEmbeddedReportId(repositoryId: string): Promise<string | null> {
    const report = await this.prisma.analysisReport.findFirst({
      where: { repositoryId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, embeddingStatus: true },
    });
    return report?.embeddingStatus === 'ready' ? report.id : null;
  }

  async relatedIssues(
    repositoryId: string,
    reportId: string,
    question: string,
  ) {
    const files =
      question.match(
        /\b[\w./-]+\.(?:tsx?|jsx?|py|java|go|rb|php|cs|rs|json)\b/g,
      ) ?? [];
    const severity = /\b(critical|high|medium|low)\b/i
      .exec(question)?.[1]
      ?.toLowerCase();
    const category = /\bsecurity\b/i.test(question)
      ? 'security'
      : /\bsecrets?\b/i.test(question)
        ? 'secrets'
        : /\bduplicat/i.test(question)
          ? 'duplication'
          : /\bquality\b/i.test(question)
            ? 'code_quality'
            : undefined;
    if (!files.length && !severity && !category) return [];
    const report = await this.prisma.analysisReport.findUniqueOrThrow({
      where: { id: reportId },
      include: { repository: { select: { fullName: true } } },
    });
    const issues = await this.prisma.issue.findMany({
      where: {
        repositoryId,
        reportId,
        ...(files.length
          ? {
              OR: files
                .slice(0, 5)
                .map((filePath) => ({ filePath: { contains: filePath } })),
            }
          : {}),
        ...(severity ? { severity } : {}),
        ...(category ? { category } : {}),
      },
      orderBy: [{ severityRank: 'asc' }, { filePath: 'asc' }],
      take: 10,
    });
    return issues.map((issue) => ({
      chunkType: 'issue',
      content: `[${issue.severity}] [${issue.category}] ${issue.title} in ${issue.filePath}${issue.line ? ` line ${issue.line}` : ''}. ${issue.description}`,
      metadata: {
        issueId: issue.id,
        filePath: issue.filePath,
        line: issue.line,
        reportId,
        commitSha: report.commitSha,
        sourceUrl: sourceUrl(
          report.repository.fullName,
          report.commitSha,
          issue.filePath,
          issue.line,
        ),
      },
    }));
  }

  async similarChunks(
    repositoryId: string,
    queryEmbedding: number[],
    limit = 6,
    reportId?: string | null,
  ): Promise<{ content: string; metadata: any; chunkType: string }[]> {
    // The database column is vector(768).
    if (queryEmbedding.length !== 768) {
      throw new Error(
        `Query embedding must have 768 dimensions, got ${queryEmbedding.length}`,
      );
    }

    const vector = `[${queryEmbedding.join(',')}]`;

    if (!reportId) return [];

    return this.prisma.$queryRaw<any[]>`
      SELECT content, metadata, "chunkType"
      FROM "RepoEmbedding"
      WHERE "repositoryId" = ${repositoryId} AND "reportId" = ${reportId}
      ORDER BY CASE WHEN "chunkType" = 'stats' THEN 0 ELSE 1 END, embedding <=> ${vector}::vector
      LIMIT ${limit}
    `;
  }
}
