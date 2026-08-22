import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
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

  @Post(':repositoryId')
  async chat(
    @Param('repositoryId') repositoryId: string,
    @Body() dto: ChatDto,
  ) {
    return this.chatService.chat(
      repositoryId,
      dto.repoName,
      dto.message,
      dto.history,
    );
  }
}
