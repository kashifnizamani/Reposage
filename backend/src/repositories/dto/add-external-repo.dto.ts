import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class AddExternalRepoDto {
  @ApiProperty({ example: 'https://github.com/owner/repo' })
  @IsString()
  repoUrl: string;
}
