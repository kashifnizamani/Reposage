/**
 * Makes sure every sample issue has an AI verdict (normal mode, with code),
 * and runs the ABLATION (same issues, rule + message only, no code) whose
 * results are cached in research/output/ablation-no-context.json.
 * Resumable — safe to re-run after hitting the daily Gemini limit.
 *
 *   npm run research:triage-sample -- --user <github-username> [--skip-ablation]
 */
import * as fs from 'fs';
import * as path from 'path';
import { Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  TriageInput,
  TriageResult,
  TriageService,
  triageSettings,
} from '../../ai/triage.service';
import { writeFile } from '../csv.util';
import {
  createContext,
  findUser,
  OUTPUT_DIR,
  parseArgs,
  runCli,
} from './common';

const logger = new Logger('TriageSample');
const ABLATION_FILE = path.join(OUTPUT_DIR, 'ablation-no-context.json');

const INPUT_SELECT = {
  id: true,
  tool: true,
  category: true,
  severity: true,
  ruleId: true,
  title: true,
  description: true,
  filePath: true,
  line: true,
  snippet: true,
  snippetStartLine: true,
} as const;

runCli('TriageSample', async () => {
  const args = parseArgs();
  const app = await createContext();
  const prisma = app.get(PrismaService);
  const triage = app.get(TriageService, { strict: false });
  const user = await findUser(prisma, args.user);
  const { batchSize } = triageSettings();

  const sampleWhere = { evalSample: true, repository: { ownerId: user.id } };
  const total = await prisma.issue.count({ where: sampleWhere });
  if (!total) throw new Error('No sample yet — run research:sample first.');

  // 1) Normal triage (with code) for sample issues without a verdict
  const missing: TriageInput[] = await prisma.issue.findMany({
    where: { ...sampleWhere, aiVerdict: null },
    orderBy: { evalSampleOrder: 'asc' },
    select: INPUT_SELECT,
  });
  logger.log(
    `With-code triage: ${total - missing.length}/${total} already done, ${missing.length} to go`,
  );

  for (let i = 0; i < missing.length; i += batchSize) {
    const batch = missing.slice(i, i + batchSize);
    const { results } = await triage.classify(batch, { withContext: true });
    await saveVerdicts(prisma, results);
    logger.log(
      `  with code: ${Math.min(i + batchSize, missing.length)}/${missing.length}`,
    );
  }

  // 2) Ablation: same issues WITHOUT code (not stored in the DB)
  if (!args['skip-ablation']) {
    const cache: Record<string, TriageResult> = fs.existsSync(ABLATION_FILE)
      ? JSON.parse(fs.readFileSync(ABLATION_FILE, 'utf-8'))
      : {};
    const all: TriageInput[] = await prisma.issue.findMany({
      where: sampleWhere,
      orderBy: { evalSampleOrder: 'asc' },
      select: INPUT_SELECT,
    });
    const todo = all.filter((i) => !cache[i.id]);
    logger.log(
      `No-code ablation: ${all.length - todo.length}/${all.length} already done, ${todo.length} to go`,
    );

    for (let i = 0; i < todo.length; i += batchSize) {
      const batch = todo.slice(i, i + batchSize);
      const { results } = await triage.classify(batch, { withContext: false });
      for (const r of results) cache[r.id] = r;
      writeFile(ABLATION_FILE, JSON.stringify(cache, null, 2)); // save progress each batch
      logger.log(
        `  without code: ${Math.min(i + batchSize, todo.length)}/${todo.length}`,
      );
    }
  }

  logger.log('Done. Next: finish labelling, then run research:evaluate.');
  await app.close();
});

async function saveVerdicts(prisma: PrismaService, results: TriageResult[]) {
  const now = new Date();
  await prisma.$transaction(
    results.map((r) =>
      prisma.issue.update({
        where: { id: r.id },
        data: {
          aiVerdict: r.verdict,
          aiConfidence: r.confidence,
          aiReason: r.reason,
          aiFix: r.fix || null,
          aiVerifiedAt: now,
        },
      }),
    ),
  );
}
