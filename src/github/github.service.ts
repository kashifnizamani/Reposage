import { Injectable } from '@nestjs/common';
import axios from 'axios';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class GithubService {
  constructor(private prisma: PrismaService) {}

  async fetchUserRepos(accessToken: string) {
    const res = await axios.get('https://api.github.com/user/repos', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/vnd.github+json',
      },
      params: { per_page: 100 },
    });
    return res.data;
  }

  async syncUserRepos(userId: string, accessToken: string) {
    const repos = await this.fetchUserRepos(accessToken);

    for (const repo of repos) {
      const githubIdStr = repo.id.toString();

      await this.prisma.repository.upsert({
        // Search by the UNIQUE githubRepoId, NOT the internal 'id'
        where: { githubRepoId: githubIdStr },
        update: {
          name: repo.name,
          fullName: repo.full_name,
          language: repo.language || '',
          stars: repo.stargazers_count,
          forks: repo.forks_count,
          size: repo.size,
        },
        create: {
          githubRepoId: githubIdStr,
          name: repo.name,
          fullName: repo.full_name,
          language: repo.language || '',
          stars: repo.stargazers_count,
          forks: repo.forks_count,
          size: repo.size,

          owner: {
            connect: { id: userId },
          },
        },
      });
    }

    return { synced: repos.length };
  }
}
