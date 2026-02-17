import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { RepoResponseDto } from './dto/repo-response.dto';
import { RepoDetailDto } from './dto/repo-detail.dto';

@Injectable()
export class RepositoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async getRepositoryById(repoId: string): Promise<RepoDetailDto> {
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
      throw new NotFoundException(`Repository with id ${repoId} not found`);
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

  async getReposByUserId(userId: string): Promise<RepoResponseDto[]> {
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
