import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { AnalysisResponse } from '../dto/analysis-response.dto';

export type JobStatus =
  | 'pending'
  | 'cloning'
  | 'running'
  | 'completed'
  | 'failed';

export interface AnalysisJob {
  id: string;
  status: JobStatus;
  step: string;
  result?: AnalysisResponse;
  error?: string;
  createdAt: Date;
  completedAt?: Date;
}

const PURGE_INTERVAL_MS = 10 * 60 * 1000; // run cleanup every 10 minutes
const FINISHED_JOB_TTL_MS = 60 * 60 * 1000; // keep finished jobs for 1 hour
const STUCK_JOB_TTL_MS = 3 * 60 * 60 * 1000; // drop never-finished jobs after 3 hours

@Injectable()
export class JobStore implements OnModuleDestroy {
  private readonly logger = new Logger(JobStore.name);
  private readonly jobs = new Map<string, AnalysisJob>();
  private readonly purgeTimer: NodeJS.Timeout;

  constructor() {
    // Previously purgeOld() existed but was never called -> memory leak.
    this.purgeTimer = setInterval(() => this.purgeOld(), PURGE_INTERVAL_MS);
    // Don't keep the Node process alive just for this timer
    this.purgeTimer.unref?.();
  }

  onModuleDestroy(): void {
    clearInterval(this.purgeTimer);
  }

  create(id: string): AnalysisJob {
    const job: AnalysisJob = {
      id,
      status: 'pending',
      step: 'Queued',
      createdAt: new Date(),
    };
    this.jobs.set(id, job);
    return job;
  }

  update(id: string, patch: Partial<AnalysisJob>): void {
    const job = this.jobs.get(id);
    if (job) Object.assign(job, patch);
  }

  get(id: string): AnalysisJob | undefined {
    return this.jobs.get(id);
  }

  /** Number of jobs that are still queued / cloning / running. */
  countActive(): number {
    let count = 0;
    for (const job of this.jobs.values()) {
      if (job.status !== 'completed' && job.status !== 'failed') count++;
    }
    return count;
  }

  /**
   * Removes finished jobs older than 1 hour, and jobs that never finished
   * after 3 hours. Running jobs are never removed early, so a user who is
   * polling a job won't suddenly get a 404.
   */
  purgeOld(): void {
    const now = Date.now();
    let removed = 0;

    for (const [id, job] of this.jobs.entries()) {
      const finished = job.status === 'completed' || job.status === 'failed';
      const finishedAt = (job.completedAt ?? job.createdAt).getTime();

      if (
        (finished && now - finishedAt > FINISHED_JOB_TTL_MS) ||
        (!finished && now - job.createdAt.getTime() > STUCK_JOB_TTL_MS)
      ) {
        this.jobs.delete(id);
        removed++;
      }
    }

    if (removed > 0) {
      this.logger.log(`Purged ${removed} old analysis job(s)`);
    }
  }
}
