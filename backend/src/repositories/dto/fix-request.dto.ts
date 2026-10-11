import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

export class FixRequestDto {
  @ApiPropertyOptional({
    description: 'Generate a new suggestion instead of the saved one',
  })
  @IsOptional()
  @IsBoolean()
  refresh?: boolean;
}
