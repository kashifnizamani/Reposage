import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import { PrismaService } from 'src/prisma/prisma.service';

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
        issues: true,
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

    // Embed in batches of 20
    const batchSize = 20;

    for (let i = 0; i < chunks.length; i += batchSize) {
      const batch = chunks.slice(i, i + batchSize);

      const embedResults = await Promise.all(
        batch.map(async (chunk) => {
          const result = await this.genAI.models.embedContent({
            model: embeddingModel,
            contents: chunk.content,
            config: {
              outputDimensionality: embeddingDimensions,
            },
          });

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

  async similarChunks(
    repositoryId: string,
    queryEmbedding: number[],
    limit = 6,
  ): Promise<{ content: string; metadata: any; chunkType: string }[]> {
    // The database column is vector(768).
    if (queryEmbedding.length !== 768) {
      throw new Error(
        `Query embedding must have 768 dimensions, got ${queryEmbedding.length}`,
      );
    }

    const vector = `[${queryEmbedding.join(',')}]`;

    const results = await this.prisma.$queryRaw<any[]>`
      SELECT
        content,
        metadata,
        "chunkType"
      FROM "RepoEmbedding"
      WHERE "repositoryId" = ${repositoryId}
      ORDER BY embedding <=> ${vector}::vector
      LIMIT ${limit}
    `;

    return results;
  }
}
