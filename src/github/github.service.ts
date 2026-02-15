import { Injectable } from '@nestjs/common';
import axios from 'axios';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class GithubService {
  constructor(private prisma: PrismaService) {}

  // Fetch repos from GitHub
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
      await this.prisma.repository.upsert({
        where: { id: repo.id.toString() },
        update: {
          name: repo.name,
          fullName: repo.full_name,
          language: repo.language || '',
          stars: repo.stargazers_count,
          forks: repo.forks_count,
          size: repo.size,
        },
        create: {
          githubRepoId: repo.id.toString(),
          name: repo.name,
          fullName: repo.full_name,
          language: repo.language || '',
          stars: repo.stargazers_count,
          forks: repo.forks_count,
          size: repo.size,
          ownerId: userId,
        },
      });
    }

    return { synced: repos.length };
  }

  async getReposByUserId(userId: string) {
    return this.prisma.repository.findMany({
      where: { ownerId: userId },
      select: {
        id: true,
        name: true,
        fullName: true,
        language: true,
        stars: true,
        forks: true,
        size: true,
      },
    });
  }
}
