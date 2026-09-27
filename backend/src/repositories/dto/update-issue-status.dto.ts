import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export const ISSUE_STATUSES = [
  'open',
  'acknowledged',
  'wont_fix',
  'fixed',
] as const;

export type IssueStatus = (typeof ISSUE_STATUSES)[number];

export class UpdateIssueStatusDto {
  @ApiProperty({ enum: ISSUE_STATUSES })
  @IsIn(ISSUE_STATUSES as unknown as string[])
  status: IssueStatus;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
