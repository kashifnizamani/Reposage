/**
 * End-to-end tests: boots the REAL Nest app (real guards, pipes, routing)
 * with the database replaced by a mock, then calls it over HTTP.
 * No Postgres, GitHub or Gemini needed.
 */
process.env.JWT_SECRET = 'e2e-secret';
process.env.GITHUB_CLIENT_ID = 'e2e';
process.env.GITHUB_CLIENT_SECRET = 'e2e';
process.env.GITHUB_CALLBACK_URL = 'http://localhost:3000/auth/github/callback';
process.env.GEMINI_API_KEY = 'e2e';

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('RepoSage API (e2e)', () => {
  let app: INestApplication;
  let token: string;

  // Tables used by the background workers (durable analysis jobs, AI queue):
  // empty, so the workers start and find nothing to do.
  const queueTable = () => ({
    count: jest.fn().mockResolvedValue(0),
    findMany: jest.fn().mockResolvedValue([]),
    findFirst: jest.fn().mockResolvedValue(null),
    findUnique: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockResolvedValue({}),
    update: jest.fn().mockResolvedValue({}),
    updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    upsert: jest.fn().mockResolvedValue({}),
  });

  const prismaMock: any = {
    analysisJobRecord: queueTable(),
    aiGenerationJob: queueTable(),
    $executeRaw: jest.fn().mockResolvedValue(0),
    // Interactive transactions run the callback against the same mock
    $transaction: jest.fn((arg: any) =>
      typeof arg === 'function' ? arg(prismaMock) : Promise.all(arg),
    ),
    $queryRaw: jest.fn().mockResolvedValue([{ ok: 1 }]),
    repository: {
      findUnique: jest.fn().mockResolvedValue({
        id: 'r1',
        ownerId: 'someone-else',
        fullName: 'a/b',
      }),
      findMany: jest.fn().mockResolvedValue([]),
    },
    user: {
      findUnique: jest.fn().mockResolvedValue({
        id: 'u1',
        username: 'ahmed',
        githubId: '1',
        avatarUrl: null,
      }),
    },
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleRef.createNestApplication();
    // Same pipe as main.ts
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    token = app.get(JwtService).sign({ sub: 'u1', username: 'ahmed' });
  });

  afterAll(async () => {
    await app.close();
  });

  const auth = () => ({ Authorization: `Bearer ${token}` });

  it('GET /health -> ok', () =>
    request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect((res) =>
        expect(res.body).toMatchObject({ status: 'ok', database: 'up' }),
      ));

  describe('authentication is required', () => {
    it.each([
      ['get', '/users'],
      ['get', '/repositories/dashboard-stats'],
      ['get', '/repositories/issues/global'],
      ['post', '/analysis/run'],
      ['get', '/chat/r1/sessions'],
      ['post', '/repositories/issues/i1/fix'],
    ])('%s %s -> 401 without a token', (method, url) =>
      (request(app.getHttpServer()) as any)[method](url).expect(401),
    );
  });

  it('GET /users returns only the current user, without the token', async () => {
    const res = await request(app.getHttpServer())
      .get('/users')
      .set(auth())
      .expect(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].id).toBe('u1');
    expect(res.body[0].accessToken).toBeUndefined();
  });

  it('GET /users/:id of someone else -> 403', () =>
    request(app.getHttpServer()).get('/users/other').set(auth()).expect(403));

  it("GET /repositories/:id of someone else's repo -> 403", () =>
    request(app.getHttpServer())
      .get('/repositories/7b0b6b0e-4a5e-4f59-9a51-0b6c7f0f1a11')
      .set(auth())
      .expect(403));

  it('POST /analysis/public validates the URL -> 400', () =>
    request(app.getHttpServer())
      .post('/analysis/public')
      .send({ repoUrl: 'https://gitlab.com/a/b' })
      .expect(400));

  it('POST /auth/exchange with a bad code -> 400', () =>
    request(app.getHttpServer())
      .post('/auth/exchange')
      .send({ code: 'f'.repeat(64) })
      .expect(400));

  it('PATCH issue status rejects invalid statuses -> 400', () =>
    request(app.getHttpServer())
      .patch('/repositories/issues/i1/status')
      .set(auth())
      .send({ status: 'deleted' })
      .expect(400));

  describe('research mode (Labelling page)', () => {
    afterEach(() => delete process.env.RESEARCH_MODE);

    it('is hidden by default: status says disabled, labelling API returns 404', async () => {
      const status = await request(app.getHttpServer())
        .get('/research/status')
        .set(auth())
        .expect(200);
      expect(status.body).toEqual({ enabled: false });

      await request(app.getHttpServer())
        .get('/research/labelling/queue')
        .set(auth())
        .expect(404);
    });

    it('can be switched on with RESEARCH_MODE=true', async () => {
      process.env.RESEARCH_MODE = 'true';
      const status = await request(app.getHttpServer())
        .get('/research/status')
        .set(auth())
        .expect(200);
      expect(status.body).toEqual({ enabled: true });
    });
  });
});
