import { Module } from '@nestjs/common';
import { AiService } from './ai.service';
import { PrismaModule } from 'src/prisma/prisma.module';
import { EmbeddingService } from './embedding.service';

@Module({
  imports: [PrismaModule],
  providers: [AiService],
  exports: [AiService, EmbeddingService],
})
export class AiModule {}
