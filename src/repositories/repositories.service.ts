import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class RepositoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async getRepositoryById(repoId: string) {
    const repo = await this.prisma.repository.findUnique({
      where: { id: repoId },
      include: {
        owner: true,
        scores: {
          orderBy: { calculatedAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!repo) {
      throw new Error('Repository not found');
    }

    const latestScore = repo.scores[0];

    return {
      id: repo.id,
      name: repo.name,
      fullName: repo.fullName,
      language: repo.language,
      stars: repo.stars,
      forks: repo.forks,
      size: repo.size,
      owner: repo.owner.username,
      healthScore: latestScore?.score ?? null,
      lastAnalyzed: latestScore?.calculatedAt ?? null,
    };
  }
}
