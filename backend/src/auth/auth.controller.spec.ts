import { BadRequestException } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthCodeStore } from './auth-code.store';

describe('AuthController', () => {
  let store: AuthCodeStore;
  let controller: AuthController;
  const users = { upsertGithubUser: jest.fn().mockResolvedValue({ id: 'u1', username: 'ahmed' }) };
  const github = { syncUserRepos: jest.fn().mockResolvedValue({ synced: 1 }) };
  const jwt = { sign: jest.fn().mockReturnValue('signed.jwt.token') };

  beforeEach(() => {
    store = new AuthCodeStore();
    controller = new AuthController(users as any, github as any, jwt as any, store);
    delete process.env.FRONTEND_URL;
  });

  afterEach(() => store.onModuleDestroy());

  it('SECURITY: redirects with a one-time code, never the JWT itself', async () => {
    const res = { redirect: jest.fn() };
    const req = { user: { githubId: '1', username: 'ahmed', accessToken: 'gho_x' } };

    await controller.githubCallback(req as any, res as any);

    const url: string = res.redirect.mock.calls[0][0];
    expect(url).toMatch(/^http:\/\/localhost:5173\/auth\/callback\?code=[0-9a-f]{64}$/);
    expect(url).not.toContain('signed.jwt.token');

    const code = url.split('code=')[1];
    expect(controller.exchange({ code })).toEqual({ token: 'signed.jwt.token' });
  });

  it('uses FRONTEND_URL when set', async () => {
    process.env.FRONTEND_URL = 'https://reposage.app/';
    const res = { redirect: jest.fn() };
    await controller.githubCallback({ user: { githubId: '1', username: 'a', accessToken: 't' } } as any, res as any);
    expect(res.redirect.mock.calls[0][0]).toMatch(/^https:\/\/reposage\.app\/auth\/callback\?code=/);
  });

  it('still logs in when repo sync fails', async () => {
    github.syncUserRepos.mockRejectedValueOnce(new Error('GitHub down'));
    const res = { redirect: jest.fn() };
    await controller.githubCallback({ user: { githubId: '1', username: 'a', accessToken: 't' } } as any, res as any);
    expect(res.redirect).toHaveBeenCalled();
  });

  it('rejects an unknown or reused code with 400 (not 401)', () => {
    const code = store.issue('jwt');
    controller.exchange({ code });
    expect(() => controller.exchange({ code })).toThrow(BadRequestException);
  });
});
