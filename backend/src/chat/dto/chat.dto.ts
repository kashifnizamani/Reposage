import { IsArray, IsString, ValidateNested, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';

export class ChatMessageDto {
  @IsString()
  role: 'user' | 'model';

  @IsString()
  content: string;
}

export class ChatDto {
  @IsString()
  message: string;

  @IsString()
  repoName: string;

  @IsOptional()
  @IsString()
  sessionId?: string;
}
