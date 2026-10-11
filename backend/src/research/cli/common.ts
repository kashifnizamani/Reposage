import { INestApplicationContext, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import * as path from 'path';
import { AppModule } from '../../app.module';
import { PrismaService } from '../../prisma/prisma.service';
import { readCsv, repoKey } from '../csv.util';

/** Research files live in <backend>/research */
export const RESEARCH_DIR = path.join(process.cwd(), 'research');
export const OUTPUT_DIR = path.join(RESEARCH_DIR, 'output');

export interface BenchmarkRepo {
  url: string;
  key: string; // owner/repo, lower-case
  owner: string;
  repo: string;
  group: string;
  sonarKey?: string;
}

/** --name value  /  --flag  → { name: 'value', flag: 'true' } */
export function parseArgs(
  argv = process.argv.slice(2),
): Record<string, string> {
  const args: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const name = argv[i].slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      args[name] = next;
      i++;
    } else args[name] = 'true';
  }
  return args;
}

export function loadRepos(
  file = path.join(RESEARCH_DIR, 'repos.csv'),
): BenchmarkRepo[] {
  const rows = readCsv(file);
  if (!rows.length) throw new Error(`No repositories found in ${file}`);
  return rows.map((r) => {
    const key = repoKey(r.url);
    const [owner, repo] = key.split('/');
    return {
      url: r.url,
      key,
      owner,
      repo,
      group: r.group || 'unknown',
      sonarKey: r.sonarKey || undefined,
    };
  });
}

/** Boots the Nest application without the HTTP server. */
export async function createContext(): Promise<INestApplicationContext> {
  return NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
}

/** Finds the RepoSage user by GitHub username (--user). */
export async function findUser(prisma: PrismaService, username?: string) {
  if (!username) {
    throw new Error(
      'Pass your GitHub username: --user <username> (log in to RepoSage once first)',
    );
  }
  const user = await prisma.user.findFirst({
    where: { username: { equals: username, mode: 'insensitive' } },
    select: { id: true, username: true },
  });
  if (!user)
    throw new Error(
      `No RepoSage user "${username}". Log in with GitHub once, then retry.`,
    );
  return user;
}

/** Latest report per benchmark repo (owned by the user). Missing repos are skipped. */
export async function latestReports(
  prisma: PrismaService,
  userId: string,
  repos: BenchmarkRepo[],
) {
  const out: { repo: BenchmarkRepo; repositoryId: string; report: any }[] = [];
  for (const repo of repos) {
    const repository = await prisma.repository.findFirst({
      where: {
        ownerId: userId,
        fullName: { equals: repo.key, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (!repository) continue;
    const report = await prisma.analysisReport.findFirst({
      where: { repositoryId: repository.id },
      orderBy: { createdAt: 'desc' },
      include: { healthScore: true },
    });
    if (report) out.push({ repo, repositoryId: repository.id, report });
  }
  return out;
}

/** Runs a CLI main() with clean error handling and exit codes. */
export function runCli(name: string, main: () => Promise<void>): void {
  const logger = new Logger(name);
  main()
    .then(() => process.exit(0))
    .catch((err) => {
      logger.error(err?.message ?? err);
      process.exit(1);
    });
}

export const fmt = (v: number | null | undefined, d = 2) =>
  v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d);
