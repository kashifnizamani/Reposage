import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { PrismaService } from 'src/prisma/prisma.service';
import { assertIssueOwner } from 'src/common/utils/ownership.util';
import { ResearchService } from './research.service';
import { LabelIssueDto, LabellingQueueQueryDto } from './dto/label-issue.dto';
import { isResearchMode, ResearchModeGuard } from './research-mode.guard';

/**
 * Endpoints used by the Labelling page (building the evaluation ground truth).
 * The labelling endpoints exist only when RESEARCH_MODE=true (see ResearchModeGuard).
 */
@ApiTags('Research')
@ApiBearerAuth()
@Controller('research')
@UseGuards(JwtAuthGuard)
export class ResearchController {
  constructor(
    private readonly researchService: ResearchService,
    private readonly prisma: PrismaService,
  ) {}

  /** Lets the frontend decide whether to show the Labelling page at all. */
  @Get('status')
  @ApiOperation({ summary: 'Is research mode (the Labelling page) enabled?' })
  getStatus() {
    return { enabled: isResearchMode() };
  }

  @Get('labelling/queue')
  @UseGuards(ResearchModeGuard)
  @ApiOperation({
    summary:
      'Next unlabelled issues of the evaluation sample (AI verdict hidden)',
  })
  getQueue(@Query() query: LabellingQueueQueryDto, @Request() req: any) {
    return this.researchService.getLabellingQueue(
      req.user.id,
      query.labeler ?? 1,
    );
  }

  @Patch('issues/:issueId/label')
  @UseGuards(ResearchModeGuard)
  @ApiOperation({ summary: 'Save a human label for an issue' })
  async label(
    @Param('issueId') issueId: string,
    @Body() dto: LabelIssueDto,
    @Request() req: any,
  ) {
    await assertIssueOwner(this.prisma, issueId, req.user.id);
    return this.researchService.labelIssue(issueId, dto.label, dto.labeler);
  }
}
