import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class EmbeddingService {
  private readonly logger = new Logger(EmbeddingService.name);
  private readonly genAI: GoogleGenerativeAI;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    this.genAI = new GoogleGenerativeAI(
      this.config.getOrThrow<string>('GEMINI_API_KEY'),
    );
  }

  async embedAndStore(reportId: string, repositoryId: string): Promise<void> {
    const report = await this.prisma.analysisReport.findUniqueOrThrow({
      where: { id: reportId },
      include: { issues: true, aiSummary: true },
    });

    // Delete old embeddings for this report
    await this.prisma.repoEmbedding.deleteMany({ where: { reportId } });

    const chunks: { type: string; content: string; metadata: object }[] = [];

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
        content: `EXECUTIVE SUMMARY: ${s.executiveSummary}\nTOP PRIORITIES: ${(s.topPriorities as string[]).join(', ')}\nQUICK WINS: ${(s.quickWins as string[]).join(', ')}`,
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

    // Embed in batches of 20
    const model = this.genAI.getGenerativeModel({
      model: 'text-embedding-004',
    });
    const batchSize = 20;

    for (let i = 0; i < chunks.length; i += batchSize) {
      const batch = chunks.slice(i, i + batchSize);

      const embedResults = await Promise.all(
        batch.map((c) =>
          model.embedContent(c.content).then((r) => r.embedding.values),
        ),
      );

      for (let j = 0; j < batch.length; j++) {
        const chunk = batch[j];
        const vector = `[${embedResults[j].join(',')}]`;
        await this.prisma.$executeRaw`
          INSERT INTO "RepoEmbedding" (id, "createdAt", "repositoryId", "reportId", "chunkType", content, metadata, embedding)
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
    }

    this.logger.log(`Embedded ${chunks.length} chunks for report ${reportId}`);
  }

  async similarChunks(
    repositoryId: string,
    queryEmbedding: number[],
    limit = 6,
  ): Promise<{ content: string; metadata: any; chunkType: string }[]> {
    const vector = `[${queryEmbedding.join(',')}]`;
    const results = await this.prisma.$queryRaw<any[]>`
      SELECT content, metadata, "chunkType"
      FROM "RepoEmbedding"
      WHERE "repositoryId" = ${repositoryId}
      ORDER BY embedding <=> ${vector}::vector
      LIMIT ${limit}
    `;
    return results;
  }
}
