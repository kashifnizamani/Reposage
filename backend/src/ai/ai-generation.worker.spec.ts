import { AiGenerationWorker } from './ai-generation.worker';

describe('durable AI queue', () => {
  it('rejects overlapping generation without changing the report', async () => {
    const tx = {
      $executeRaw: jest.fn(),
      aiGenerationJob: {
        findUnique: jest.fn().mockResolvedValue({ status: 'running' }),
      },
      analysisReport: { update: jest.fn() },
    };
    const prisma = { $transaction: (callback: any) => callback(tx) };
    const worker = new AiGenerationWorker(prisma as any, {} as any, {} as any);
    await expect(worker.enqueue('report', 'repo')).rejects.toThrow(
      'already running',
    );
    expect(tx.analysisReport.update).not.toHaveBeenCalled();
  });
  it('persists queued work and report state atomically', async () => {
    const tx = {
      $executeRaw: jest.fn(),
      aiGenerationJob: {
        findUnique: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
        upsert: jest.fn(),
      },
      analysisReport: { update: jest.fn() },
    };
    const prisma = { $transaction: jest.fn((callback: any) => callback(tx)) };
    await new AiGenerationWorker(prisma as any, {} as any, {} as any).enqueue(
      'report',
      'repo',
    );
    expect(tx.aiGenerationJob.upsert).toHaveBeenCalled();
    expect(tx.analysisReport.update).toHaveBeenCalledWith({
      where: { id: 'report' },
      data: { aiStatus: 'pending', embeddingStatus: 'pending' },
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });
});
