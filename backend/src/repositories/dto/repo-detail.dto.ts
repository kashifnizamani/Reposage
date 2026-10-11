import { ApiProperty } from '@nestjs/swagger';

class AiSummaryDto {
  @ApiProperty() executiveSummary: string;
  @ApiProperty() topPriorities: string[];
  @ApiProperty() quickWins: string[];
}

class IssueDto {
  @ApiProperty() id: string;
  @ApiProperty() tool: string;
  @ApiProperty() category: string;
  @ApiProperty() severity: string;
  @ApiProperty() title: string;
  @ApiProperty() description: string;
  @ApiProperty() filePath: string;
  @ApiProperty({ nullable: true }) line: number | null;
  @ApiProperty({ nullable: true }) column: number | null;
  @ApiProperty({ nullable: true }) endLine: number | null;
  @ApiProperty({ nullable: true }) relatedFile: string | null;
  @ApiProperty({ nullable: true }) ruleId: string | null;
  @ApiProperty({ nullable: true }) snippet?: string | null;
  @ApiProperty({ nullable: true }) snippetStartLine?: number | null;
  @ApiProperty({
    nullable: true,
    enum: ['true_positive', 'false_positive', 'uncertain'],
  })
  aiVerdict?: string | null;
  @ApiProperty({ nullable: true }) aiConfidence?: number | null;
  @ApiProperty({ nullable: true }) aiReason?: string | null;
  @ApiProperty({ nullable: true }) aiFix?: string | null;
}

class LatestReportDto {
  @ApiProperty() embeddingStatus: string;
  @ApiProperty({ enum: ['none', 'running', 'completed', 'failed'] })
  triageStatus: string;
  @ApiProperty({ nullable: true }) triageError: string | null;
  @ApiProperty({
    nullable: true,
    description: 'Health score without likely false positives',
  })
  adjustedScore: number | null;
  @ApiProperty({ nullable: true }) commitSha: string | null;
  @ApiProperty({ nullable: true }) branch: string | null;
  @ApiProperty({ nullable: true }) linesOfCode: number | null;
  @ApiProperty({ nullable: true }) scanMetadata: unknown;
  @ApiProperty({ nullable: true }) scoringVersion: string | null;
  @ApiProperty() id: string;
  @ApiProperty() createdAt: Date;
  @ApiProperty() totalIssues: number;
  @ApiProperty() critical: number;
  @ApiProperty() high: number;
  @ApiProperty() medium: number;
  @ApiProperty() low: number;
  @ApiProperty() securityCount: number;
  @ApiProperty() codeQualityCount: number;
  @ApiProperty() secretsCount: number;
  @ApiProperty() duplicationCount: number;
  @ApiProperty() aiStatus: string;
  @ApiProperty({ type: () => AiSummaryDto, nullable: true })
  aiSummary: AiSummaryDto | null;
  @ApiProperty({ type: () => [IssueDto] })
  issues: IssueDto[];
}

export class RepoDetailDto {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
  @ApiProperty() fullName: string;
  @ApiProperty() language: string;
  @ApiProperty() stars: number;
  @ApiProperty() forks: number;
  @ApiProperty() size: number;
  @ApiProperty() owner: string;
  @ApiProperty() isExternal: boolean;
  @ApiProperty({ nullable: true }) healthScore: number | null;
  @ApiProperty({ nullable: true }) lastAnalyzed: Date | null;
  @ApiProperty({ type: () => LatestReportDto, nullable: true })
  latestReport: LatestReportDto | null;
}
