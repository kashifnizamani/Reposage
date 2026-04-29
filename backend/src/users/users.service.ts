import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserResponseDto } from './dto/user-response.dto';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  // Combined create/update logic into one source of truth
  async upsertGithubUser(data: {
    githubId: string;
    username: string;
    avatarUrl?: string;
    accessToken: string;
  }): Promise<UserResponseDto> {
    return this.prisma.user.upsert({
      where: { githubId: data.githubId },
      update: {
        username: data.username,
        avatarUrl: data.avatarUrl,
        accessToken: data.accessToken,
      },
      create: data,
    });
  }

  async findByGithubId(githubId: string): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { githubId },
    });

    if (!user) {
      throw new NotFoundException(`User with githubId ${githubId} not found`);
    }
    return user;
  }

  async getUserById(id: string): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      throw new NotFoundException(`User with id ${id} not found`);
    }
    return user;
  }

  async getAllUsers(): Promise<UserResponseDto[]> {
    return this.prisma.user.findMany();
  }
}
