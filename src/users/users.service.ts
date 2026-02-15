import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async createGithubUser(data: {
    githubId: string;
    username: string;
    avatarUrl?: string;
  }) {
    return this.prisma.user.create({
      data,
    });
  }

  async findByGithubId(githubId: string) {
    return this.prisma.user.findUnique({
      where: { githubId },
    });
  }

  async findOrCreateGithubUser(data: {
    githubId: string;
    username: string;
    avatarUrl?: string;
    accessToken: string;
  }) {
    const existing = await this.prisma.user.findUnique({
      where: { githubId: data.githubId },
    });

    if (existing) {
      return this.prisma.user.update({
        where: { githubId: data.githubId },
        data: {
          username: data.username,
          avatarUrl: data.avatarUrl,
          accessToken: data.accessToken,
        },
      });
    }

    return this.prisma.user.create({
      data,
    });
  }
}
