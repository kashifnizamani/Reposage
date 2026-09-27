import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly genAI: GoogleGenAI;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    this.genAI = new GoogleGenAI({
      apiKey: this.config.getOrThrow<string>('GEMINI_API_KEY'),
    });
  }

  async summarizeAndStore(reportId: string): Promise<void> {
    await this.prisma.analysisReport.update({
      where: { id: reportId },
      data: { aiStatus: 'pending' },
    });

    try {
      const report = await this.prisma.analysisReport.findUniqueOrThrow({
        where: { id: reportId },
        include: {
          issues: { orderBy: [{ severityRank: 'asc' }, { filePath: 'asc' }] },
        },
      });

      const grouped: Record<string, typeof report.issues> = {};

      for (const issue of report.issues) {
        if (!grouped[issue.category]) {
          grouped[issue.category] = [];
        }

        grouped[issue.category].push(issue);
      }

      const issueLines = Object.entries(grouped)
        .map(([cat, issues]) => {
          const top5 = issues.slice(0, 5);

          const lines = top5
            .map((i) => `  - [${i.severity}] ${i.title} in ${i.filePath}`)
            .join('\n');

          return `${cat.toUpperCase()} (${issues.length} total):\n${lines}`;
        })
        .join('\n\n');

      const prompt = `
You are a code quality analyst. Analyze these repository issues and respond with ONLY a JSON object.

Repository stats:
- Total issues: ${report.totalIssues}
- Critical: ${report.critical}, High: ${report.high}, Medium: ${report.medium}, Low: ${report.low}
- Security issues: ${report.securityCount}
- Code quality issues: ${report.codeQualityCount}
- Secrets exposed: ${report.secretsCount}
- Code duplication: ${report.duplicationCount}

Top issues by category:
${issueLines}

Respond with exactly this JSON structure:
{
  "executiveSummary": "2-3 sentences describing overall health and most critical concerns",
  "topPriorities": [
    "Specific actionable item 1",
    "Specific actionable item 2",
    "Specific actionable item 3"
  ],
  "quickWins": [
    "Easy fix 1",
    "Easy fix 2"
  ]
}

topPriorities: 3-5 items, most impactful things to fix first.
quickWins: 2-3 low-effort, high-value fixes the developer can do immediately.
Be specific — mention actual file names or categories from the data above.
      `.trim();

      // Generate structured JSON response
      const geminiResult = await this.genAI.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
        },
      });

      const text = geminiResult.text?.trim() ?? '';

      if (!text) {
        throw new Error('Gemini returned an empty response');
      }

      // Strip markdown fences if present
      const clean = text.replace(/^```json\n?/, '').replace(/\n?```$/, '');

      const parsed = JSON.parse(clean);

      await this.prisma.aiSummary.upsert({
        where: { reportId },
        create: {
          reportId,
          executiveSummary: parsed.executiveSummary,
          topPriorities: parsed.topPriorities,
          quickWins: parsed.quickWins,
        },
        update: {
          executiveSummary: parsed.executiveSummary,
          topPriorities: parsed.topPriorities,
          quickWins: parsed.quickWins,
        },
      });

      await this.prisma.analysisReport.update({
        where: { id: reportId },
        data: { aiStatus: 'ready' },
      });

      this.logger.log(`AI summary generated for report ${reportId}`);
    } catch (error: any) {
      this.logger.error(
        `AI summary failed for report ${reportId}: ${error.message}`,
      );

      await this.prisma.analysisReport.update({
        where: { id: reportId },
        data: { aiStatus: 'failed' },
      });
    }
  }
}
