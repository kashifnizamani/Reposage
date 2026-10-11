import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { seededRandom, shuffle } from './stats';
import { HumanLabel } from './dto/label-issue.dto';

/** How many sample issues the second rater labels (for Cohen's κ). */
export const secondRaterSize = () =>
  Math.max(10, Number(process.env.RESEARCH_SECOND_RATER_SIZE) || 50);

/** Issue fields shown to a labeller — deliberately WITHOUT the AI verdict (blind labelling). */
const LABELLING_SELECT = {
  id: true,
  tool: true,
  category: true,
  severity: true,
  title: true,
  ruleId: true,
  description: true,
  filePath: true,
  line: true,
  endLine: true,
  relatedFile: true,
  snippet: true,
  snippetStartLine: true,
  evalSampleOrder: true,
  humanLabel: true,
  humanLabel2: true,
  repository: { select: { fullName: true } },
} as const;

@Injectable()
export class ResearchService {
  constructor(private readonly prisma: PrismaService) {}

  /** Next unlabelled sample issues for a labeller, plus progress. */
  async getLabellingQueue(userId: string, labeler: 1 | 2, limit = 20) {
    const base = {
      evalSample: true,
      repository: { ownerId: userId },
      ...(labeler === 2 ? { evalSampleOrder: { lt: secondRaterSize() } } : {}),
    };
    const unlabeled =
      labeler === 1 ? { humanLabel: null } : { humanLabel2: null };

    const [issues, total, remaining] = await Promise.all([
      this.prisma.issue.findMany({
        where: { ...base, ...unlabeled },
        orderBy: { evalSampleOrder: 'asc' },
        take: limit,
        select: LABELLING_SELECT,
      }),
      this.prisma.issue.count({ where: base }),
      this.prisma.issue.count({ where: { ...base, ...unlabeled } }),
    ]);

    return {
      labeler,
      total,
      labeled: total - remaining,
      issues: issues.map(
        ({ humanLabel, humanLabel2, repository, ...issue }) => ({
          ...issue,
          repository: repository.fullName,
        }),
      ),
    };
  }

  async labelIssue(issueId: string, label: HumanLabel, labeler: 1 | 2) {
    return this.prisma.issue.update({
      where: { id: issueId },
      data:
        labeler === 1
          ? { humanLabel: label, labeledAt: new Date() }
          : { humanLabel2: label },
      select: { id: true, humanLabel: true, humanLabel2: true },
    });
  }

  /**
   * Builds the evaluation sample: stratified by tool (proportional, with a
   * minimum per tool), from the latest report of each given repository, only
   * issues that have a code snippet. Seeded ⇒ reproducible. Replaces any
   * previous sample (existing human labels are kept on the issues).
   */
  async createSample(params: {
    userId: string;
    repositoryIds: string[];
    size: number;
    minPerTool: number;
    seed: number;
  }): Promise<{
    sampled: number;
    byTool: Record<string, number>;
    available: Record<string, number>;
  }> {
    const random = seededRandom(params.seed);

    const latestReportIds: string[] = [];
    for (const repositoryId of params.repositoryIds) {
      const report = await this.prisma.analysisReport.findFirst({
        where: { repositoryId, repository: { ownerId: params.userId } },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });
      if (report) latestReportIds.push(report.id);
    }

    const candidates = await this.prisma.issue.findMany({
      where: { reportId: { in: latestReportIds }, snippet: { not: null } },
      select: { id: true, tool: true },
      orderBy: { id: 'asc' }, // stable input order ⇒ reproducible sample
    });

    const byTool = new Map<string, string[]>();
    for (const c of candidates) {
      if (!byTool.has(c.tool)) byTool.set(c.tool, []);
      byTool.get(c.tool)!.push(c.id);
    }

    const available = Object.fromEntries(
      [...byTool].map(([t, ids]) => [t, ids.length]),
    );
    const total = candidates.length;
    const size = Math.min(params.size, total);

    // Proportional allocation with a floor, then trim/fill to the exact size
    const tools = [...byTool.keys()].sort();
    const quota = new Map<string, number>();
    for (const tool of tools) {
      const n = byTool.get(tool)!.length;
      const proportional = Math.round((n / Math.max(total, 1)) * size);
      quota.set(tool, Math.min(n, Math.max(proportional, params.minPerTool)));
    }
    let allocated = [...quota.values()].reduce((a, b) => a + b, 0);
    // trim from the largest tools / fill into tools with spare issues
    const bySize = () =>
      [...tools].sort((a, b) => quota.get(b)! - quota.get(a)!);
    while (allocated > size) {
      const t = bySize().find(
        (x) =>
          quota.get(x)! > Math.min(params.minPerTool, byTool.get(x)!.length),
      );
      if (!t) break;
      quota.set(t, quota.get(t)! - 1);
      allocated--;
    }
    while (allocated < size) {
      const t = bySize().find((x) => quota.get(x)! < byTool.get(x)!.length);
      if (!t) break;
      quota.set(t, quota.get(t)! + 1);
      allocated++;
    }

    const chosen: string[] = [];
    for (const tool of tools) {
      chosen.push(
        ...shuffle(byTool.get(tool)!, random).slice(0, quota.get(tool)!),
      );
    }
    const ordered = shuffle(chosen, random); // interleave tools for labelling

    await this.prisma.issue.updateMany({
      where: { evalSample: true, repository: { ownerId: params.userId } },
      data: { evalSample: false, evalSampleOrder: null },
    });
    for (let i = 0; i < ordered.length; i += 100) {
      await this.prisma.$transaction(
        ordered.slice(i, i + 100).map((id, j) =>
          this.prisma.issue.update({
            where: { id },
            data: { evalSample: true, evalSampleOrder: i + j },
          }),
        ),
      );
    }

    return {
      sampled: ordered.length,
      byTool: Object.fromEntries(tools.map((t) => [t, quota.get(t)!])),
      available,
    };
  }
}
