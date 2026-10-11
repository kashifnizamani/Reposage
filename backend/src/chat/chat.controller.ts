import { RequestQuotaGuard } from 'src/common/guards/request-quota.guard';
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { ChatService } from './chat.service';
import { ChatDto } from './dto/chat.dto';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  assertChatSessionOwner,
  assertRepoOwner,
} from 'src/common/utils/ownership.util';

@ApiTags('Chat')
@ApiBearerAuth()
@Controller('chat')
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly prisma: PrismaService,
  ) {}

  // Get all sessions for a repo (only if you own the repo)
  @Get(':repositoryId/sessions')
  async getSessions(
    @Param('repositoryId') repositoryId: string,
    @Request() req: any,
  ) {
    await assertRepoOwner(this.prisma, repositoryId, req.user.id);
    return this.chatService.getSessions(repositoryId, req.user.id);
  }

  // Get messages for a specific session (only if the session is yours)
  @Get('sessions/:sessionId/messages')
  async getMessages(
    @Param('sessionId') sessionId: string,
    @Request() req: any,
  ) {
    await assertChatSessionOwner(this.prisma, sessionId, req.user.id);
    return this.chatService.getSessionMessages(sessionId);
  }

  // Send a message (only about a repo you own)
  @Post(':repositoryId')
  @UseGuards(RequestQuotaGuard)
  async chat(
    @Param('repositoryId') repositoryId: string,
    @Body() dto: ChatDto,
    @Request() req: any,
  ) {
    const repo = await assertRepoOwner(this.prisma, repositoryId, req.user.id);

    return this.chatService.chat(
      repositoryId,
      repo.fullName,
      req.user.id,
      dto.message,
      dto.sessionId,
    );
  }
}
