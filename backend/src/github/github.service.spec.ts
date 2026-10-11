import axios from 'axios';
import { GithubService } from './github.service';

jest.mock('axios');

describe('GithubService', () => {
  it('upserts every repo returned by GitHub for the user', async () => {
    (axios.get as jest.Mock).mockResolvedValue({
      data: [
        {
          id: 1,
          name: 'a',
          full_name: 'me/a',
          language: 'TypeScript',
          stargazers_count: 3,
          forks_count: 1,
          size: 10,
        },
        {
          id: 2,
          name: 'b',
          full_name: 'me/b',
          language: null,
          stargazers_count: 0,
          forks_count: 0,
          size: 1,
        },
      ],
    });
    const prisma = { repository: { upsert: jest.fn().mockResolvedValue({}) } };
    const service = new GithubService(prisma as any);

    const result = await service.syncUserRepos('u1', 'token');

    expect(result).toEqual({ synced: 2 });
    expect(prisma.repository.upsert).toHaveBeenCalledTimes(2);
    const second = prisma.repository.upsert.mock.calls[1][0];
    expect(second.where).toEqual({
      githubRepoId_ownerId: { githubRepoId: '2', ownerId: 'u1' },
    });
    expect(second.create.language).toBe(''); // null language handled
    expect(
      (axios.get as jest.Mock).mock.calls[0][1].headers.Authorization,
    ).toBe('Bearer token');
  });
});
