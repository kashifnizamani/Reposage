/**
 * Fetches SonarQube / SonarCloud quality ratings for every benchmark repo
 * (the external baseline for RQ1). Scan the repos first with research/sonar-scan.sh.
 *
 *   SONAR_URL=http://localhost:9000 SONAR_TOKEN=... npm run research:sonar
 *
 * Project key = the "sonarKey" column in repos.csv, or reposage_<owner>_<repo>.
 */
import * as path from 'path';
import { Logger } from '@nestjs/common';
import axios from 'axios';
import { toCsv, writeFile } from '../csv.util';
import { loadRepos, OUTPUT_DIR, parseArgs, runCli } from './common';

const logger = new Logger('Sonar');
const METRICS = [
  'sqale_rating', // maintainability (1 = A … 5 = E)
  'reliability_rating',
  'security_rating',
  'sqale_debt_ratio', // technical debt ratio %
  'bugs',
  'vulnerabilities',
  'code_smells',
  'ncloc',
  'duplicated_lines_density',
];

export const sonarProjectKey = (owner: string, repo: string) =>
  `reposage_${owner}_${repo}`.replace(/[^A-Za-z0-9_.:-]/g, '_');

runCli('Sonar', async () => {
  const args = parseArgs();
  const baseUrl = (process.env.SONAR_URL || 'http://localhost:9000').replace(
    /\/+$/,
    '',
  );
  const token = process.env.SONAR_TOKEN;
  if (!token)
    throw new Error(
      'Set SONAR_TOKEN (SonarQube → My Account → Security → Generate token).',
    );

  const rows: Record<string, unknown>[] = [];
  for (const repo of loadRepos(args.repos)) {
    const key = repo.sonarKey || sonarProjectKey(repo.owner, repo.repo);
    try {
      const { data } = await axios.get(`${baseUrl}/api/measures/component`, {
        params: { component: key, metricKeys: METRICS.join(',') },
        headers: { Authorization: `Bearer ${token}` },
        timeout: 20000,
      });
      const measures = Object.fromEntries(
        (data.component?.measures ?? []).map((m: any) => [
          m.metric,
          Number(m.value),
        ]),
      );
      rows.push({
        repo: repo.key,
        sonarKey: key,
        ...Object.fromEntries(METRICS.map((m) => [m, measures[m] ?? ''])),
      });
      logger.log(
        `${repo.key}: maintainability=${measures.sqale_rating ?? '—'} reliability=${measures.reliability_rating ?? '—'} security=${measures.security_rating ?? '—'}`,
      );
    } catch (error: any) {
      logger.warn(
        `${repo.key}: not found in Sonar (${error?.response?.status ?? error.message}) — scan it first`,
      );
      rows.push({
        repo: repo.key,
        sonarKey: key,
        ...Object.fromEntries(METRICS.map((m) => [m, ''])),
      });
    }
  }
  writeFile(path.join(OUTPUT_DIR, 'sonar.csv'), toCsv(rows));
  logger.log('Saved → research/output/sonar.csv');
});
