import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsDate, ValidateNested, IsArray } from 'class-validator';
import { Type } from 'class-transformer';
import { AnalysisSummary } from './analysis-summary.dto';
import { AnalysisIssue } from './analysis-issue.dto';
import { HealthInfoDto } from './healthinfo.dto';

export class AnalysisResponse {
  @ApiProperty() commitSha?: string;
  @ApiProperty() linesOfCode?: number;
  @ApiProperty() scoringVersion?: string;
  @ApiProperty() scanMetadata?: Record<string, any>;
  @ApiProperty({ example: 'my-repo' })
  @IsString()
  repository: string;

  @ApiProperty({ example: 'main' })
  @IsString()
  branch: string;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  analyzedAt: Date;

  @ApiProperty({ type: AnalysisSummary })
  @ValidateNested()
  @Type(() => AnalysisSummary)
  summary: AnalysisSummary;

  @ApiProperty({ type: HealthInfoDto })
  @ValidateNested()
  @Type(() => HealthInfoDto)
  health: HealthInfoDto;

  @ApiProperty({ type: [AnalysisIssue] }) // Note the brackets for arrays
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AnalysisIssue)
  issues: AnalysisIssue[];
}
