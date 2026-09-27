import { NotFoundException } from '@nestjs/common';
import { UsersService } from './users.service';

describe('UsersService', () => {
  const prisma = {
    user: {
      upsert: jest.fn(),
      findUnique: jest.fn(),
    },
  };
  const service = new UsersService(prisma as any);

  beforeEach(() => jest.clearAllMocks());

  it('SECURITY: never selects the GitHub access token', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', username: 'a', githubId: '1', avatarUrl: null });
    await service.getUserById('u1');

    const { select } = prisma.user.findUnique.mock.calls[0][0];
    expect(select).toBeDefined();
    expect(select.accessToken).toBeUndefined();
  });

  it('SECURITY: does not persist the GitHub access token on login', async () => {
    prisma.user.upsert.mockResolvedValue({ id: 'u1' });
    await service.upsertGithubUser({
      githubId: '1',
      username: 'ahmed',
      accessToken: 'gho_secret',
    });

    const args = prisma.user.upsert.mock.calls[0][0];
    expect(JSON.stringify(args.create)).not.toContain('gho_secret');
    expect(args.update.accessToken).toBeNull();
    expect(args.select.accessToken).toBeUndefined();
  });

  it('throws 404 for unknown users', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.getUserById('x')).rejects.toBeInstanceOf(NotFoundException);
  });
});
