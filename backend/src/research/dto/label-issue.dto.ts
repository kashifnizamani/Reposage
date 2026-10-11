import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt } from 'class-validator';

export const HUMAN_LABELS = [
  'true_positive',
  'false_positive',
  'unsure',
] as const;
export type HumanLabel = (typeof HUMAN_LABELS)[number];

export class LabelIssueDto {
  @ApiProperty({ enum: HUMAN_LABELS })
  @IsIn(HUMAN_LABELS as unknown as string[])
  label: HumanLabel;

  @ApiProperty({
    enum: [1, 2],
    description: '1 = main labeller, 2 = second rater',
  })
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2])
  labeler: 1 | 2;
}

export class LabellingQueueQueryDto {
  @ApiProperty({ enum: [1, 2], required: false })
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2])
  labeler: 1 | 2 = 1;
}
