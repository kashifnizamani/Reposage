import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsEnum,
  IsOptional,
  IsNumber,
  IsNotEmpty,
} from 'class-validator';
import * as analysisTypes from '../types/analysis.types';

export class AnalysisIssue {
  @ApiPropertyOptional() sourceUrl?: string | null;
  @ApiProperty({ description: 'Unique identifier for the issue' })
  @IsString()
  @IsNotEmpty()
  id: string;

  @ApiProperty({
    enum: ['eslint', 'ruff', 'semgrep', 'gitleaks', 'jscpd'],
  })
  @IsString()
  // Note: If you convert your types to actual Enums, use @IsEnum(AnalysisTool)
  tool: analysisTypes.AnalysisTool;

  @ApiProperty({ enum: ['security', 'code_quality', 'secrets', 'duplication'] })
  @IsString()
  category: analysisTypes.IssueCategory;

  @ApiProperty({ enum: ['low', 'medium', 'high', 'critical'] })
  @IsString()
  severity: analysisTypes.IssueSeverity;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsString()
  filePath: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  line?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  column?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  endLine?: number;

  @ApiPropertyOptional({
    description: 'Path to the duplicated file, if applicable',
  })
  @IsOptional()
  @IsString()
  relatedFile?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ruleId?: string;
}
