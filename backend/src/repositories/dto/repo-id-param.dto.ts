import { IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RepoIdParamDto {
  @IsUUID()
  @ApiProperty({
    example: '695eab58-110b-4068-ab45-b30376cea980',
    description: 'Repository UUID',
  })
  repoId: string;
}
