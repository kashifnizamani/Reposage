import {
  ConflictException,
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { AiService } from './ai.service';
import { EmbeddingService } from './embedding.service';

@Injectable()
export class AiGenerationWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private readonly logger = new Logger(AiGenerationWorker.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly embeddings: EmbeddingService,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => {
      void this.tick().catch((error) => this.logger.error(error.message));
    }, 5000);
    this.timer.unref?.();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
  async enqueue(reportId: string, repositoryId: string) {
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(7265832)`;
      const existing = await tx.aiGenerationJob.findUnique({
        where: { reportId },
      });
      if (existing && ['pending', 'running'].includes(existing.status))
        throw new ConflictException('Summary generation is already running');
      if (
        (await tx.aiGenerationJob.count({
          where: { status: { in: ['pending', 'running'] } },
        })) >= 20
      )
        throw new ConflictException('AI queue is busy. Please retry shortly.');
      await tx.aiGenerationJob.upsert({
        where: { reportId },
        create: { reportId, repositoryId },
        update: { status: 'pending', createdAt: new Date() },
      });
      await tx.analysisReport.update({
        where: { id: reportId },
        data: { aiStatus: 'pending', embeddingStatus: 'pending' },
      });
    });
  }
  private async tick() {
    // Expired workers release their report for a user-requested retry.
    const stale = await this.prisma.aiGenerationJob.findMany({
      where: {
        status: 'running',
        updatedAt: { lt: new Date(Date.now() - 15 * 60 * 1000) },
      },
    });
    for (const job of stale)
      await this.prisma.$transaction(async (tx) => {
        const changed = await tx.aiGenerationJob.updateMany({
          where: { id: job.id, status: 'running', updatedAt: job.updatedAt },
          data: { status: 'failed' },
        });
        if (changed.count)
          await tx.analysisReport.update({
            where: { id: job.reportId },
            data: { aiStatus: 'failed', embeddingStatus: 'failed' },
          });
      });
    const job = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(7265832)`;
      if (
        (await tx.aiGenerationJob.count({ where: { status: 'running' } })) >= 2
      )
        return null;
      const next = await tx.aiGenerationJob.findFirst({
        where: { status: 'pending' },
        orderBy: { createdAt: 'asc' },
      });
      if (!next) return null;
      await tx.aiGenerationJob.update({
        where: { id: next.id },
        data: { status: 'running' },
      });
      return next;
    });
    if (!job) return;
    const heartbeat = setInterval(() => {
      void this.prisma.aiGenerationJob
        .updateMany({
          where: { id: job.id, status: 'running' },
          data: { updatedAt: new Date() },
        })
        .catch((error) => this.logger.error(error.message));
    }, 30_000);
    heartbeat.unref?.();
    try {
      await this.ai.summarizeAndStore(job.reportId);
      await this.embeddings.embedAndStore(job.reportId, job.repositoryId);
      await this.prisma.aiGenerationJob.update({
        where: { id: job.id },
        data: { status: 'completed' },
      });
    } catch (error: any) {
      this.logger.error(`AI generation failed: ${error.message}`);
      await this.prisma.$transaction([
        this.prisma.analysisReport.update({
          where: { id: job.reportId },
          data: { embeddingStatus: 'failed' },
        }),
        this.prisma.aiGenerationJob.update({
          where: { id: job.id },
          data: { status: 'failed' },
        }),
      ]);
    } finally {
      clearInterval(heartbeat);
    }
  }
}
