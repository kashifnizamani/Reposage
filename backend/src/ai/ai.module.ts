import { AiGenerationWorker } from './ai-generation.worker';
import { Module } from '@nestjs/common';
import { AiService } from './ai.service';
import { PrismaModule } from 'src/prisma/prisma.module';
import { EmbeddingService } from './embedding.service';
import { TriageService } from './triage.service';
import { FixSuggestionService } from './fix-suggestion.service';

@Module({
  imports: [PrismaModule],
  providers: [
    AiService,
    EmbeddingService,
    AiGenerationWorker,
    TriageService,
    FixSuggestionService,
  ],
  exports: [
    AiService,
    EmbeddingService,
    AiGenerationWorker,
    TriageService,
    FixSuggestionService,
  ],
})
export class AiModule {}
