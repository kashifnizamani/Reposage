import { Injectable } from '@nestjs/common';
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
  step: string; // human-readable current step for the frontend
  result?: AnalysisResponse;
  error?: string;
  createdAt: Date;
  completedAt?: Date;
}

@Injectable()
export class JobStore {
  // Simple in-memory map — good enough for FYP demos
  private readonly jobs = new Map<string, AnalysisJob>();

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

  // Clean up jobs older than 1 hour to avoid memory leak in long-running demos
  purgeOld(): void {
    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    for (const [id, job] of this.jobs.entries()) {
      if (job.createdAt.getTime() < oneHourAgo) {
        this.jobs.delete(id);
      }
    }
  }
}
