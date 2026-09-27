import { AppController } from './app.controller';
import { AppService } from './app.service';

describe('AppController (health)', () => {
  it('reports ok when the database answers', async () => {
    const prisma = { $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]) };
    const controller = new AppController(new AppService(prisma as any));
    await expect(controller.getHealth()).resolves.toMatchObject({ status: 'ok', database: 'up' });
  });

  it('reports degraded when the database is down', async () => {
    const prisma = { $queryRaw: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')) };
    const controller = new AppController(new AppService(prisma as any));
    await expect(controller.getHealth()).resolves.toMatchObject({
      status: 'degraded',
      database: 'down',
    });
  });
});
