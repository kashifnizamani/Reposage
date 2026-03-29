import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsString } from 'class-validator';

export class HealthInfoDto {
  @ApiProperty({ description: 'Health score of the repository', example: 85 })
  @IsNumber()
  score: number;

  @ApiProperty({ description: 'Health grade of the repository', example: 'A' })
  @IsString()
  grade: string;
}
