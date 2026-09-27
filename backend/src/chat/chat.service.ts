import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import { EmbeddingService } from 'src/ai/embedding.service';
import { PrismaService } from 'src/prisma/prisma.service';

export interface ChatMessage {
  role: 'user' | 'model';
  content: string;
}

export interface ChatResponse {
  reply: string;
  sessionId: string;
  sources: { content: string; chunkType: string; metadata: any }[];
}

/** How many previous messages are sent to Gemini as conversation history. */
const MAX_HISTORY_MESSAGES = 20;

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);
  private readonly genAI: GoogleGenAI;

  constructor(
    private readonly config: ConfigService,
    private readonly embeddingService: EmbeddingService,
    private readonly prisma: PrismaService,
  ) {
    this.genAI = new GoogleGenAI({
      apiKey: this.config.getOrThrow<string>('GEMINI_API_KEY'),
    });
  }

  async getOrCreateSession(
    repositoryId: string,
    userId: string,
    sessionId?: string,
  ): Promise<string> {
    if (sessionId) {
      const existing = await this.prisma.chatSession.findFirst({
        where: { id: sessionId, repositoryId, userId },
      });
      if (existing) return existing.id;
    }

    const session = await this.prisma.chatSession.create({
      data: { repositoryId, userId },
    });
    return session.id;
  }

  async getSessionMessages(sessionId: string): Promise<ChatMessage[]> {
    const messages = await this.prisma.chatMessage.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'asc' },
    });
    return messages.map((m) => ({
      role: m.role as 'user' | 'model',
      content: m.content,
    }));
  }

  async getSessions(repositoryId: string, userId: string) {
    return this.prisma.chatSession.findMany({
      where: { repositoryId, userId },
      orderBy: { updatedAt: 'desc' },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          take: 1,
        },
      },
    });
  }

  async chat(
    repositoryId: string,
    repoName: string,
    userId: string,
    message: string,
    sessionId?: string,
  ): Promise<ChatResponse> {
    // 1. Get or create session
    const resolvedSessionId = await this.getOrCreateSession(
      repositoryId,
      userId,
      sessionId,
    );

    // 2. Load history from DB
    const history = await this.getSessionMessages(resolvedSessionId);

    // 3. Save user message immediately
    await this.prisma.chatMessage.create({
      data: {
        sessionId: resolvedSessionId,
        role: 'user',
        content: message,
      },
    });

    try {
      // 4. Embed user message
      const embeddingResult = await this.genAI.models.embedContent({
        model: 'gemini-embedding-001',
        contents: message,
        config: { outputDimensionality: 768 },
      });

      const queryEmbedding = embeddingResult.embeddings?.[0]?.values;

      if (!queryEmbedding || queryEmbedding.length !== 768) {
        throw new Error(
          `Invalid query embedding. Expected 768 dimensions, got ${
            queryEmbedding?.length ?? 0
          }`,
        );
      }

      // 5. Retrieve similar chunks — from the LATEST analysis only
      const latestReportId =
        await this.embeddingService.latestEmbeddedReportId(repositoryId);

      const chunks = await this.embeddingService.similarChunks(
        repositoryId,
        queryEmbedding,
        6,
        latestReportId,
      );

      if (chunks.length === 0) {
        const reply =
          'No analysis data found for this repository. Please run an analysis and generate an AI summary first.';
        await this.prisma.chatMessage.create({
          data: { sessionId: resolvedSessionId, role: 'model', content: reply },
        });
        return { reply, sessionId: resolvedSessionId, sources: [] };
      }

      // 6. Build context and system prompt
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

      // 7. Build contents with recent history (bounded so long chats stay fast/cheap)
      const recentHistory = history.slice(-MAX_HISTORY_MESSAGES);
      // Gemini expects the conversation to start with a user turn
      while (recentHistory.length && recentHistory[0].role !== 'user') {
        recentHistory.shift();
      }
      const contents = [
        ...recentHistory.map((msg) => ({
          role: msg.role,
          parts: [{ text: msg.content }],
        })),
        {
          role: 'user' as const,
          parts: [{ text: message }],
        },
      ];

      // 8. Generate response
      const result = await this.genAI.models.generateContent({
        model: 'gemini-2.5-flash',
        contents,
        config: { systemInstruction: systemPrompt },
      });

      const reply = result.text?.trim();

      if (!reply) {
        throw new Error('Gemini returned an empty response');
      }

      // 9. Save model response and update session timestamp
      await this.prisma.chatMessage.create({
        data: {
          sessionId: resolvedSessionId,
          role: 'model',
          content: reply,
          sources: chunks,
        },
      });

      await this.prisma.chatSession.update({
        where: { id: resolvedSessionId },
        data: { updatedAt: new Date() },
      });

      this.logger.log(`Chat message saved for session ${resolvedSessionId}`);

      return { reply, sessionId: resolvedSessionId, sources: chunks };
    } catch (error: any) {
      this.logger.error(
        `Chat failed for repo ${repositoryId}: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }
}
