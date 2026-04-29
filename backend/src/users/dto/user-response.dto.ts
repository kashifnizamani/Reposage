import { ApiProperty } from '@nestjs/swagger';
import { Expose, Transform } from 'class-transformer';

export class UserResponseDto {
  @Expose()
  @ApiProperty({ description: 'The unique UUID of the user' })
  id!: string;

  @Expose()
  @ApiProperty({ description: 'The username of the user' })
  username!: string;
  @ApiProperty()
  @Expose()
  githubId!: string;

  @Expose()
  @ApiProperty()
  @Transform(({ value }) => value ?? null) // Automatically handles the null -> undefined conversion
  avatarUrl?: string | null;
}
