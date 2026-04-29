import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, Profile } from 'passport-github2';
import { ConfigService } from '@nestjs/config';

// Define a type for what this strategy returns to 'req.user'
export interface AuthenticatedGithubUser {
  githubId: string;
  username: string;
  avatarUrl?: string;
  accessToken: string;
}

@Injectable()
export class GithubStrategy extends PassportStrategy(Strategy, 'github') {
  constructor(config: ConfigService) {
    super({
      clientID: config.getOrThrow<string>('GITHUB_CLIENT_ID'),
      clientSecret: config.getOrThrow<string>('GITHUB_CLIENT_SECRET'),
      callbackURL: config.getOrThrow<string>('GITHUB_CALLBACK_URL'),
      scope: ['user:email', 'read:user', 'public_repo'],
    });
  }

  async validate(
    accessToken: string,
    _refreshToken: string,
    profile: Profile,
  ): Promise<AuthenticatedGithubUser> {
    if (!profile) {
      throw new UnauthorizedException('GitHub profile not found');
    }

    // Extract exactly what we need
    return {
      githubId: profile.id,
      username: profile.username || profile.displayName || `user_${profile.id}`,
      avatarUrl: profile.photos?.[0]?.value,
      accessToken,
    };
  }
}
