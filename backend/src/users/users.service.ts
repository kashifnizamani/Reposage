import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserResponseDto } from './dto/user-response.dto';

/**
 * Only these fields ever leave the database through this service.
 * accessToken is deliberately NOT selected so it can never leak in a response.
 */
const SAFE_USER_SELECT = {
  id: true,
  githubId: true,
  username: true,
  avatarUrl: true,
} as const;

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  /**
   * Creates or updates the GitHub user.
   *
   * The GitHub access token is used once during login (to sync repos) and is
   * not needed afterwards, so it is no longer stored. Existing stored tokens
   * are cleared on the user's next login.
   */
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
        accessToken: null,
      },
      create: {
        githubId: data.githubId,
        username: data.username,
        avatarUrl: data.avatarUrl,
      },
      select: SAFE_USER_SELECT,
    });
  }

  async findByGithubId(githubId: string): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { githubId },
      select: SAFE_USER_SELECT,
    });

    if (!user) {
      throw new NotFoundException(`User with githubId ${githubId} not found`);
    }
    return user;
  }

  async getUserById(id: string): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: SAFE_USER_SELECT,
    });

    if (!user) {
      throw new NotFoundException(`User with id ${id} not found`);
    }
    return user;
  }
}
