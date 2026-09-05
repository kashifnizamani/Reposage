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
}

class LatestReportDto {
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
