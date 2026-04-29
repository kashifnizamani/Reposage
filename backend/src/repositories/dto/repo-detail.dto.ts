import { ApiProperty } from '@nestjs/swagger';

export class RepoDetailDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  fullName: string;

  @ApiProperty()
  language: string;

  @ApiProperty()
  stars: number;

  @ApiProperty()
  forks: number;

  @ApiProperty()
  size: number;

  @ApiProperty()
  owner: string;

  @ApiProperty({ nullable: true })
  healthScore: number | null;

  @ApiProperty({ nullable: true })
  lastAnalyzed: Date | null;
}
