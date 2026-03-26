import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

class SeverityCount {
  @ApiProperty() @IsNumber() critical: number = 0;
  @ApiProperty() @IsNumber() high: number = 0;
  @ApiProperty() @IsNumber() medium: number = 0;
  @ApiProperty() @IsNumber() low: number = 0;
}

class CategoryCount {
  @ApiProperty() @IsNumber() security: number = 0;
  @ApiProperty() @IsNumber() code_quality: number = 0;
  @ApiProperty() @IsNumber() secrets: number = 0;
  @ApiProperty() @IsNumber() duplication: number = 0;
}

export class AnalysisSummary {
  @ApiProperty()
  @IsNumber()
  totalIssues: number = 0;

  @ApiProperty({ type: SeverityCount })
  @ValidateNested()
  @Type(() => SeverityCount)
  bySeverity: SeverityCount = new SeverityCount();

  @ApiProperty({ type: CategoryCount })
  @ValidateNested()
  @Type(() => CategoryCount)
  byCategory: CategoryCount = new CategoryCount();
}
