import {
  IsArray,
  IsString,
  ValidateNested,
  IsOptional,
  IsNotEmpty,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';

export class ChatMessageDto {
  @IsString()
  role: 'user' | 'model';

  @IsString()
  content: string;
}

export class ChatDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(8000)
  message: string;

  @IsString()
  @MaxLength(200)
  repoName: string;

  @IsOptional()
  @IsString()
  sessionId?: string;
}
