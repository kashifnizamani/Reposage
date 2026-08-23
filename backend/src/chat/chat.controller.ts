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

@ApiTags('Chat')
@ApiBearerAuth()
@Controller('chat')
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  // Get all sessions for a repo
  @Get(':repositoryId/sessions')
  async getSessions(
    @Param('repositoryId') repositoryId: string,
    @Request() req: any,
  ) {
    return this.chatService.getSessions(repositoryId, req.user.id);
  }

  // Get messages for a specific session
  @Get('sessions/:sessionId/messages')
  async getMessages(@Param('sessionId') sessionId: string) {
    return this.chatService.getSessionMessages(sessionId);
  }

  // Send a message
  @Post(':repositoryId')
  async chat(
    @Param('repositoryId') repositoryId: string,
    @Body() dto: ChatDto,
    @Request() req: any,
  ) {
    return this.chatService.chat(
      repositoryId,
      dto.repoName,
      req.user.id,
      dto.message,
      dto.sessionId,
    );
  }
}
