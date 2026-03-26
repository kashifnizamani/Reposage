import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class RunAnalysisDto {
  @ApiProperty({
    description: 'GitHub repository owner',
  })
  @IsString()
  @IsNotEmpty()
  @Matches(/^[a-zA-Z0-9_.-]+$/)
  owner: string;

  @ApiProperty({
    description: 'GitHub repository name',
  })
  @IsString()
  @IsNotEmpty()
  @Matches(/^[a-zA-Z0-9_.-]+$/)
  repo: string;
}
