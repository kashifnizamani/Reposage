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
        // Embed the most important issues only (one Gemini call per chunk)
        issues: {
          orderBy: [{ severityRank: 'asc' }, { filePath: 'asc' }],
          take: MAX_EMBEDDED_ISSUES,
        },
        aiSummary: true,
      },
    });

    // Delete old embeddings for this report
    await this.prisma.repoEmbedding.deleteMany({
      where: { reportId },
    });

    const chunks: {
      type: string;
      content: string;
      metadata: object;
    }[] = [];

    // 1. Stats chunk
    chunks.push({
      type: 'stats',
      content: `REPOSITORY STATS: ${report.totalIssues} total issues. Critical: ${report.critical}, High: ${report.high}, Medium: ${report.medium}, Low: ${report.low}. Security: ${report.securityCount}, Code Quality: ${report.codeQualityCount}, Secrets: ${report.secretsCount}, Duplication: ${report.duplicationCount}.`,
      metadata: {},
    });

    // 2. AI summary chunk
    if (report.aiSummary) {
      const s = report.aiSummary as any;

      chunks.push({
        type: 'summary',
        content: `EXECUTIVE SUMMARY: ${s.executiveSummary}
TOP PRIORITIES: ${(s.topPriorities as string[]).join(', ')}
QUICK WINS: ${(s.quickWins as string[]).join(', ')}`,
        metadata: {},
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
        },
      });
    }

    // Gemini embedding model
    const embeddingModel = 'gemini-embedding-001';

    // PostgreSQL uses vector(768), so request 768-dimensional embeddings.
    const embeddingDimensions = 768;

    // Embed 5 chunks at a time (bursts of 20 parallel calls hit the free-tier
    // per-minute limit); each call is retried on temporary Gemini errors.
    const batchSize = 5;

    for (let i = 0; i < chunks.length; i += batchSize) {
      const batch = chunks.slice(i, i + batchSize);

      const embedResults = await Promise.all(
        batch.map(async (chunk) => {
          const result = await withGeminiRetry(
            () =>
              this.genAI.models.embedContent({
                model: embeddingModel,
                contents: chunk.content,
                config: {
                  outputDimensionality: embeddingDimensions,
                },
              }),
            {
              label: 'embedding',
              attempts: 5,
              maxWaitMs: 60_000,
              logger: this.logger,
            },
          );

          const values = result.embeddings?.[0]?.values;

          if (!values || values.length !== embeddingDimensions) {
            throw new Error(
              `Invalid embedding dimensions. Expected ${embeddingDimensions}, got ${values?.length ?? 0}`,
            );
          }

          return values;
        }),
      );

      // Store embeddings
      for (let j = 0; j < batch.length; j++) {
        const chunk = batch[j];
        const vector = `[${embedResults[j].join(',')}]`;

        await this.prisma.$executeRaw`
          INSERT INTO "RepoEmbedding" (
            id,
            "createdAt",
            "repositoryId",
            "reportId",
            "chunkType",
            content,
            metadata,
            embedding
          )
          VALUES (
            gen_random_uuid(),
            now(),
            ${repositoryId},
            ${reportId},
            ${chunk.type},
            ${chunk.content},
            ${JSON.stringify(chunk.metadata)}::jsonb,
            ${vector}::vector
          )
        `;
      }

      this.logger.log(
        `Embedded batch ${Math.floor(i / batchSize) + 1} (${batch.length} chunks)`,
      );
    }

    this.logger.log(`Embedded ${chunks.length} chunks for report ${reportId}`);
  }

  /**
   * Latest report of this repository that has embeddings.
   * Chat answers only from this report, so old analyses don't mix in.
   */
  async latestEmbeddedReportId(repositoryId: string): Promise<string | null> {
    const rows = await this.prisma.$queryRaw<{ reportId: string }[]>`
      SELECT e."reportId"
      FROM "RepoEmbedding" e
      JOIN "AnalysisReport" r ON r."id" = e."reportId"
      WHERE e."repositoryId" = ${repositoryId}
      ORDER BY r."createdAt" DESC
      LIMIT 1
    `;
    return rows[0]?.reportId ?? null;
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

    // When reportId is given, search only that report's chunks
    if (reportId) {
      return this.prisma.$queryRaw<any[]>`
        SELECT
          content,
          metadata,
          "chunkType"
        FROM "RepoEmbedding"
        WHERE "repositoryId" = ${repositoryId}
          AND "reportId" = ${reportId}
        ORDER BY embedding <=> ${vector}::vector
        LIMIT ${limit}
      `;
    }

    return this.prisma.$queryRaw<any[]>`
      SELECT
        content,
        metadata,
        "chunkType"
      FROM "RepoEmbedding"
      WHERE "repositoryId" = ${repositoryId}
      ORDER BY embedding <=> ${vector}::vector
      LIMIT ${limit}
    `;
  }
}
