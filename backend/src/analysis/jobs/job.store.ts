import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnModuleDestroy,
  Optional,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { AnalysisResponse } from '../dto/analysis-response.dto';
import { RunAnalysisDto } from '../dto/analysis-run.dto';

export type JobStatus =
  | 'pending'
  | 'cloning'
  | 'running'
  | 'completed'
  | 'failed';
export interface AnalysisJob {
  id: string;
  repositoryId?: string;
  status: JobStatus;
  step: string;
  result?: AnalysisResponse;
  error?: string;
  createdAt: Date;
  completedAt?: Date;
}
const ACTIVE = ['pending', 'cloning', 'running'];
const HOUR = 60 * 60 * 1000;

/** PostgreSQL is the durable job store. Unit tests may use the in-memory adapter. */
@Injectable()
export class JobStore implements OnModuleDestroy {
  private readonly logger = new Logger(JobStore.name);
  private readonly jobs = new Map<string, AnalysisJob>();
  private readonly payloads = new Map<string, RunAnalysisDto>();
  private readonly purgeTimer: NodeJS.Timeout;
  constructor(@Optional() private readonly prisma?: PrismaService) {
    this.purgeTimer = setInterval(
      () => {
        void this.purgeOld().catch((error) => this.logger.error(error.message));
      },
      10 * 60 * 1000,
    );
    this.purgeTimer.unref?.();
  }
  onModuleDestroy() {
    clearInterval(this.purgeTimer);
  }

  async create(
    id: string,
    dto: RunAnalysisDto = { owner: '', repo: '' },
    maxConcurrent = 3,
  ): Promise<AnalysisJob> {
    const job: AnalysisJob = {
      id,
      repositoryId: dto.repositoryId,
      status: 'pending',
      step: 'Queued',
      createdAt: new Date(),
    };
    if (this.prisma) {
      await this.prisma.$transaction(async (tx) => {
        // All server instances share admission limits and repository locks.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(7265831)`;
        if (
          (await tx.analysisJobRecord.count({
            where: { status: { in: ACTIVE } },
          })) >= maxConcurrent
        ) {
          throw new HttpException(
            'The analyzer is busy. Please try again shortly.',
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
        if (
          dto.repositoryId &&
          (await tx.analysisJobRecord.count({
            where: { repositoryId: dto.repositoryId, status: { in: ACTIVE } },
          }))
        ) {
          throw new HttpException(
            'This repository already has an analysis running',
            HttpStatus.CONFLICT,
          );
        }
        await tx.analysisJobRecord.create({
          data: {
            id,
            repositoryId: dto.repositoryId,
            status: 'pending',
            step: 'Queued',
            payload: { ...dto },
          },
        });
      });
    } else {
      if (
        [...this.jobs.values()].filter((entry) => ACTIVE.includes(entry.status))
          .length >= maxConcurrent
      ) {
        throw new HttpException(
          'The analyzer is busy',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      if (
        dto.repositoryId &&
        [...this.jobs.values()].some(
          (entry) =>
            entry.repositoryId === dto.repositoryId &&
            ACTIVE.includes(entry.status),
        )
      ) {
        throw new HttpException(
          'This repository already has an analysis running',
          HttpStatus.CONFLICT,
        );
      }
      this.jobs.set(id, job);
      this.payloads.set(id, dto);
    }
    return job;
  }
  async update(id: string, patch: Partial<AnalysisJob>): Promise<void> {
    if (this.prisma) {
      const { result, ...fields } = patch;
      await this.prisma.analysisJobRecord.update({
        where: { id },
        data: {
          ...fields,
          ...(result ? { result: JSON.parse(JSON.stringify(result)) } : {}),
        },
      });
    } else {
      const job = this.jobs.get(id);
      if (job) Object.assign(job, patch);
    }
  }
  async get(id: string): Promise<AnalysisJob | undefined> {
    if (!this.prisma) return this.jobs.get(id);
    const row = await this.prisma.analysisJobRecord.findUnique({
      where: { id },
    });
    if (!row) return undefined;
    return {
      ...row,
      repositoryId: row.repositoryId ?? undefined,
      status: row.status as JobStatus,
      result: (row.result as unknown as AnalysisResponse) ?? undefined,
      error: row.error ?? undefined,
      completedAt: row.completedAt ?? undefined,
    };
  }
  async latestActive(repositoryId: string): Promise<AnalysisJob | undefined> {
    if (!this.prisma)
      return [...this.jobs.values()]
        .reverse()
        .find(
          (job) =>
            job.repositoryId === repositoryId && ACTIVE.includes(job.status),
        );
    const row = await this.prisma.analysisJobRecord.findFirst({
      where: { repositoryId, status: { in: ACTIVE } },
      orderBy: { createdAt: 'desc' },
    });
    return row ? this.get(row.id) : undefined;
  }
  async claim(id: string): Promise<boolean> {
    if (this.prisma) {
      const claim = await this.prisma.analysisJobRecord.updateMany({
        where: { id, status: 'pending' },
        data: { status: 'cloning', step: 'Cloning repository…' },
      });
      return claim.count === 1;
    }
    const job = this.jobs.get(id);
    if (job?.status !== 'pending') return false;
    job.status = 'cloning';
    return true;
  }
  async pending(): Promise<{ id: string; payload: RunAnalysisDto }[]> {
    if (!this.prisma) return [];
    const rows = await this.prisma.analysisJobRecord.findMany({
      where: { status: 'pending' },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    return rows.map((row) => ({
      id: row.id,
      payload: row.payload as unknown as RunAnalysisDto,
    }));
  }
  async heartbeat(id: string) {
    if (this.prisma)
      await this.prisma.analysisJobRecord.updateMany({
        where: { id, status: { in: ACTIVE } },
        data: { updatedAt: new Date() },
      });
  }
  async hasActiveRepository(repositoryId: string) {
    if (this.prisma)
      return !!(await this.prisma.analysisJobRecord.count({
        where: { repositoryId, status: { in: ACTIVE } },
      }));
    return [...this.jobs.values()].some(
      (job) => job.repositoryId === repositoryId && ACTIVE.includes(job.status),
    );
  }
  async countActive() {
    if (this.prisma)
      return this.prisma.analysisJobRecord.count({
        where: { status: { in: ACTIVE } },
      });
    return [...this.jobs.values()].filter((job) => ACTIVE.includes(job.status))
      .length;
  }
  async purgeOld() {
    const now = Date.now();
    if (this.prisma) {
      await this.prisma.analysisJobRecord.updateMany({
        where: {
          status: { in: ['cloning', 'running'] },
          updatedAt: { lt: new Date(now - 15 * 60 * 1000) },
        },
        data: {
          status: 'failed',
          step: 'Analysis interrupted',
          error: 'Worker stopped responding. Please run analysis again.',
          completedAt: new Date(),
        },
      });
      await this.prisma.analysisJobRecord.deleteMany({
        where: {
          status: { in: ['completed', 'failed'] },
          completedAt: { lt: new Date(now - HOUR) },
        },
      });
      return;
    }
    for (const [id, job] of this.jobs) {
      const finished = !ACTIVE.includes(job.status);
      if (
        (finished &&
          now - (job.completedAt ?? job.createdAt).getTime() > HOUR) ||
        (!finished && now - job.createdAt.getTime() > 3 * HOUR)
      ) {
        this.jobs.delete(id);
        this.payloads.delete(id);
      }
    }
  }
}
