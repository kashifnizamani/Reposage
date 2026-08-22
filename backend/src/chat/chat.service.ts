import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import { EmbeddingService } from 'src/ai/embedding.service';

export interface ChatMessage {
  role: 'user' | 'model';
  content: string;
}

export interface ChatResponse {
  reply: string;
  sources: {
    content: string;
    chunkType: string;
    metadata: any;
  }[];
}

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);
  private readonly genAI: GoogleGenAI;

  constructor(
    private readonly config: ConfigService,
    private readonly embeddingService: EmbeddingService,
  ) {
    this.genAI = new GoogleGenAI({
      apiKey: this.config.getOrThrow<string>('GEMINI_API_KEY'),
    });
  }

  async chat(
    repositoryId: string,
    repoName: string,
    message: string,
    history: ChatMessage[],
  ): Promise<ChatResponse> {
    try {
      const embeddingResult = await this.genAI.models.embedContent({
        model: 'gemini-embedding-001',
        contents: message,
        config: {
          outputDimensionality: 768,
        },
      });

      const queryEmbedding = embeddingResult.embeddings?.[0]?.values;

      if (!queryEmbedding || queryEmbedding.length !== 768) {
        throw new Error(
          `Invalid query embedding. Expected 768 dimensions, got ${
            queryEmbedding?.length ?? 0
          }`,
        );
      }

      const chunks = await this.embeddingService.similarChunks(
        repositoryId,
        queryEmbedding,
        6,
      );

      if (chunks.length === 0) {
        return {
          reply:
            'No analysis data found for this repository. Please run an analysis and generate an AI summary first.',
          sources: [],
        };
      }

      const context = chunks
        .map((chunk, index) => `[Source ${index + 1}]\n${chunk.content}`)
        .join('\n\n');

      const systemPrompt = `You are RepoSage, an AI code quality assistant for the repository "${repoName}".

Your job is to answer questions about this repository's code quality, security issues, and analysis results.

IMPORTANT RULES:
- Answer ONLY using the repository analysis context provided below.
- Do not invent issues, files, line numbers, or statistics.
- Reference actual file names when available.
- Reference line numbers when available.
- Mention severity levels when relevant.
- Mention issue categories when relevant.
- Give specific and actionable recommendations.
- Keep answers concise and easy to understand.

If the answer cannot be determined from the provided context, respond with exactly:

"I don't have enough information about that from this repository's analysis."

REPOSITORY ANALYSIS CONTEXT:
${context}`;

      const contents = [
        ...history.map((msg) => ({
          role: msg.role,
          parts: [{ text: msg.content }],
        })),
        {
          role: 'user' as const,
          parts: [{ text: message }],
        },
      ];

      const result = await this.genAI.models.generateContent({
        model: 'gemini-2.5-flash',
        contents,
        config: {
          systemInstruction: systemPrompt,
        },
      });

      const reply = result.text?.trim();

      if (!reply) {
        throw new Error('Gemini returned an empty response');
      }

      this.logger.log(`Chat response generated for repo ${repositoryId}`);

      return {
        reply,
        sources: chunks,
      };
    } catch (error: any) {
      this.logger.error(
        `Chat failed for repo ${repositoryId}: ${error.message}`,
        error.stack,
      );

      throw error;
    }
  }
}
