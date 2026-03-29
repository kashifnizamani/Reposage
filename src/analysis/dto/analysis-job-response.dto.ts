import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AnalysisResponse } from './analysis-response.dto';

export class AnalysisJobResponseDto {
  @ApiProperty()
  jobId: string;

  @ApiProperty({
    enum: ['pending', 'cloning', 'running', 'completed', 'failed'],
  })
  status: string;

  @ApiProperty({
    example: 'Running ESLint, Semgrep, Gitleaks and JSCPD in parallel…',
  })
  step: string;

  @ApiPropertyOptional({ type: AnalysisResponse })
  result?: AnalysisResponse;

  @ApiPropertyOptional()
  error?: string;
}
