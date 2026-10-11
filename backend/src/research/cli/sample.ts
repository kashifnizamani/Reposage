/**
 * Creates the evaluation sample of issues to label (stratified by tool, seeded).
 *
 *   npm run research:sample -- --user <github-username> [--size 300] [--min-per-tool 30] [--seed 42]
 */
import { Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ResearchService, secondRaterSize } from '../research.service';
import {
  createContext,
  findUser,
  latestReports,
  loadRepos,
  parseArgs,
  runCli,
} from './common';

const logger = new Logger('Sample');

runCli('Sample', async () => {
  const args = parseArgs();
  const app = await createContext();
  const prisma = app.get(PrismaService);
  const research = app.get(ResearchService, { strict: false });

  const user = await findUser(prisma, args.user);
  const reports = await latestReports(prisma, user.id, loadRepos(args.repos));
  if (!reports.length)
    throw new Error(
      'No analyzed benchmark repositories — run research:benchmark first.',
    );

  const result = await research.createSample({
    userId: user.id,
    repositoryIds: reports.map((r) => r.repositoryId),
    size: Number(args.size) || 300,
    minPerTool: Number(args['min-per-tool']) || 30,
    seed: Number(args.seed) || 42,
  });

  logger.log(
    `Sample created: ${result.sampled} issues from ${reports.length} repositories`,
  );
  logger.log(`Available per tool: ${JSON.stringify(result.available)}`);
  logger.log(`Sampled per tool:   ${JSON.stringify(result.byTool)}`);
  logger.log(`Second rater labels the first ${secondRaterSize()} of them.`);
  logger.log(
    'Next: open RepoSage → Labelling, then run research:triage-sample.',
  );
  await app.close();
});
