/**
 * Computes every result of the evaluation (RQ1–RQ3 + performance) and writes:
 *   research/output/results.md      tables + key findings (paste into the report)
 *   research/output/report.html     same, with charts (open in a browser)
 *   research/output/results.json    raw numbers
 *   research/output/repo-scores.csv one row per repository
 *   research/output/charts/*.svg    charts (insert into Word)
 *
 * Works with partial data: sections without data say what is missing.
 *
 *   npm run research:evaluate -- --user <github-username>
 */
import * as fs from 'fs';
import * as path from 'path';
import { Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  TriageResult,
  TriageService,
  triageSettings,
} from '../../ai/triage.service';
import {
  DEFAULT_DECAY,
  scoreFromImpact,
} from '../../analysis/utils/health-score.util';
import { readCsv, repoKey, toCsv, writeFile } from '../csv.util';
import {
  binaryMetrics,
  BinaryMetrics,
  bootstrapCI,
  cohenKappa,
  correlationStrength,
  icc2,
  iccStrength,
  kappaStrength,
  mean,
  median,
  permutationPValue,
  spearman,
} from '../stats';
import { barChart, confusionChart, lineChart, scatterChart } from '../charts';
import {
  createContext,
  findUser,
  fmt,
  latestReports,
  loadRepos,
  OUTPUT_DIR,
  parseArgs,
  RESEARCH_DIR,
  runCli,
} from './common';

const logger = new Logger('Evaluate');

// ─── Report building blocks ──────────────────────────────────────────────────
interface Table {
  caption: string;
  headers: string[];
  rows: (string | number)[][];
}
interface Section {
  title: string;
  paragraphs: string[];
  tables: Table[];
  charts: { file: string; caption: string }[];
}
const sections: Section[] = [];
const results: Record<string, unknown> = {};
const charts: Record<string, string> = {};

function section(title: string): Section {
  const s: Section = { title, paragraphs: [], tables: [], charts: [] };
  sections.push(s);
  return s;
}
function chart(s: Section, file: string, caption: string, svg: string) {
  charts[file] = svg;
  s.charts.push({ file, caption });
}

// ─── Correlation helper ──────────────────────────────────────────────────────
interface Corr {
  label: string;
  n: number;
  rho: number;
  ci: [number, number];
  p: number;
  strength: string;
}
function correlate(
  label: string,
  x: (number | null)[],
  y: (number | null)[],
): Corr {
  const pairs = x
    .map((v, i) => [v, y[i]])
    .filter(
      ([a, b]) => Number.isFinite(a as number) && Number.isFinite(b as number),
    ) as number[][];
  const xs = pairs.map((p) => p[0]);
  const ys = pairs.map((p) => p[1]);
  if (pairs.length < 4)
    return {
      label,
      n: pairs.length,
      rho: NaN,
      ci: [NaN, NaN],
      p: NaN,
      strength: 'n/a',
    };
  const rho = spearman(xs, ys);
  return {
    label,
    n: pairs.length,
    rho,
    ci: bootstrapCI(pairs.length, (idx) =>
      spearman(
        idx.map((i) => xs[i]),
        idx.map((i) => ys[i]),
      ),
    ),
    p: permutationPValue(xs, ys),
    strength: correlationStrength(rho),
  };
}
const corrRow = (c: Corr) => [
  c.label,
  c.n,
  fmt(c.rho, 3),
  `[${fmt(c.ci[0], 2)}, ${fmt(c.ci[1], 2)}]`,
  c.p < 0.001 ? '< 0.001' : fmt(c.p, 3),
  c.strength,
];
const CORR_HEADERS = [
  'Comparison',
  'n',
  'Spearman ρ',
  '95% CI (bootstrap)',
  'p (permutation)',
  'Strength',
];

interface RepoRow {
  repo: string;
  group: string;
  commit: string | null;
  score: number | null;
  legacy: number | null;
  adjusted: number | null;
  loc: number | null;
  impact: number | null;
  critical: number;
  secrets: number;
  totalIssues: number;
  issuesPerKloc: number | null;
  durationMs: number | null;
  tools: Record<string, number>;
  triageCalls: number | null;
  triageMs: number | null;
  humanMean: number | null;
  humanCount: number;
  sonarQuality: number | null;
  sonarDebt: number | null;
}

const pct = (v: number) =>
  Number.isFinite(v) ? `${(v * 100).toFixed(1)}%` : '—';

/** Rule-based baseline: flags findings in test / example / fixture / demo / minified files. */
const HEURISTIC_FP =
  /(^|\/)(tests?|__tests__|spec|specs|examples?|fixtures?|mocks?|__mocks__|demo|docs?|samples?)(\/|$)|\.(spec|test)\.[cm]?[jt]sx?$|\.min\.js$/i;

runCli('Evaluate', async () => {
  const args = parseArgs();
  const app = await createContext();
  const prisma = app.get(PrismaService);
  const triage = app.get(TriageService, { strict: false });
  const user = await findUser(prisma, args.user);
  const repos = loadRepos(args.repos);
  const reports = await latestReports(prisma, user.id, repos);
  const { fpThreshold } = triageSettings();

  // ─── Load ground truth files ───────────────────────────────────────────────
  const ratings = new Map<string, Map<string, number>>();
  for (const row of readCsv(path.join(RESEARCH_DIR, 'ratings.csv'))) {
    const rating = Number(row.rating);
    if (!row.repo || !row.rater || !(rating >= 1 && rating <= 5)) continue;
    const key = repoKey(row.repo);
    if (!ratings.has(key)) ratings.set(key, new Map());
    ratings.get(key)!.set(row.rater, rating);
  }
  const sonar = new Map(
    readCsv(path.join(OUTPUT_DIR, 'sonar.csv')).map((r) => [
      repoKey(r.repo),
      r,
    ]),
  );

  // ─── Per-repository data ───────────────────────────────────────────────────
  const data: RepoRow[] = [];
  for (const { repo, report } of reports) {
    const human = ratings.get(repo.key);
    const s = sonar.get(repo.key);
    const sonarRatings = [
      'sqale_rating',
      'reliability_rating',
      'security_rating',
    ]
      .map((m) => Number(s?.[m]))
      .filter((v) => v >= 1 && v <= 5);
    data.push({
      repo: repo.key,
      group: repo.group,
      commit: report.commitSha,
      score: report.healthScore?.score ?? null,
      legacy: report.legacyScore,
      adjusted: await triage.computeAdjustedScore(report.id),
      loc: report.linesOfCode,
      impact: report.impactTotal,
      critical: report.critical,
      secrets: report.secretsCount,
      totalIssues: report.totalIssues,
      issuesPerKloc: report.linesOfCode
        ? report.totalIssues / Math.max(report.linesOfCode / 1000, 1)
        : null,
      durationMs: report.durationMs,
      tools: (report.toolDurationsMs ?? {}) as Record<string, number>,
      triageCalls: report.triageCalls,
      triageMs: report.triageDurationMs,
      humanMean: human && human.size ? mean([...human.values()]) : null,
      humanCount: human?.size ?? 0,
      // Higher = better (Sonar ratings are 1 = A best … 5 = E worst)
      sonarQuality: sonarRatings.length ? 6 - mean(sonarRatings) : null,
      sonarDebt:
        s && s.sqale_debt_ratio !== '' ? Number(s.sqale_debt_ratio) : null,
    });
  }
  const withBatch4 = data.filter((d) => d.impact !== null);

  // ─── Overview ──────────────────────────────────────────────────────────────
  const overview = section('Dataset overview');
  overview.paragraphs.push(
    `Benchmark repositories: ${repos.length} listed, ${data.length} analyzed (${withBatch4.length} with full Batch-4 metrics).`,
    `Human ratings: ${[...ratings.values()].filter((m) => m.size).length} repositories rated. SonarQube data: ${data.filter((d) => d.sonarQuality !== null).length} repositories.`,
  );
  const groups = [...new Set(data.map((d) => d.group))];
  overview.tables.push({
    caption: 'Repositories per group',
    headers: [
      'Group',
      'Repos',
      'Median KLOC',
      'Median issues',
      'Mean score',
      'Mean old score',
      'Mean human rating',
    ],
    rows: groups.map((g) => {
      const rows = data.filter((d) => d.group === g);
      const nums = (f: (d: RepoRow) => number | null) =>
        rows
          .map(f)
          .filter((v): v is number => v !== null && Number.isFinite(v));
      return [
        g,
        rows.length,
        fmt(median(nums((d) => (d.loc ?? NaN) / 1000)), 1),
        fmt(median(nums((d) => d.totalIssues)), 0),
        fmt(mean(nums((d) => d.score)), 1),
        fmt(mean(nums((d) => d.legacy)), 1),
        fmt(mean(nums((d) => d.humanMean)), 2),
      ];
    }),
  });
  chart(
    overview,
    'group-scores.svg',
    'Mean health score per repository group (new vs old formula)',
    barChart(
      groups,
      [
        {
          name: 'New score',
          values: groups.map((g) =>
            mean(
              data
                .filter((d) => d.group === g && d.score !== null)
                .map((d) => d.score!),
            ),
          ),
        },
        {
          name: 'Old score',
          values: groups.map((g) =>
            mean(
              data
                .filter((d) => d.group === g && d.legacy !== null)
                .map((d) => d.legacy!),
            ),
          ),
        },
      ],
      {
        title: 'Mean health score per group',
        xLabel: 'Repository group',
        yLabel: 'Health score (0–100)',
        max: 100,
        decimals: 0,
      },
    ),
  );

  // ─── RQ1: validity of the health score ─────────────────────────────────────
  const rq1 = section(
    'RQ1 — Does the health score agree with human judgement and SonarQube?',
  );
  const raters = [
    ...new Set([...ratings.values()].flatMap((m) => [...m.keys()])),
  ].sort();
  const complete = data.filter(
    (d) =>
      raters.length >= 2 && raters.every((r) => ratings.get(d.repo)?.has(r)),
  );
  if (raters.length >= 2 && complete.length >= 3) {
    const icc = icc2(
      complete.map((d) => raters.map((r) => ratings.get(d.repo)!.get(r)!)),
    );
    results.icc = icc;
    rq1.paragraphs.push(
      `Inter-rater reliability of the human ratings (${raters.length} raters × ${complete.length} repositories): ICC(2,1) = ${fmt(icc.icc21, 3)} (${iccStrength(icc.icc21)}), ICC(2,k) = ${fmt(icc.icc2k, 3)} (${iccStrength(icc.icc2k)}). The mean rating (ICC(2,k)) is used as ground truth.`,
    );
  } else {
    rq1.paragraphs.push(
      '⏳ Human ratings missing or incomplete — fill research/ratings.csv (every rater rates every repository).',
    );
  }

  const col = (f: (d: RepoRow) => number | null) => data.map(f);
  const rq1Corrs = [
    correlate(
      'New score vs human rating',
      col((d) => d.score),
      col((d) => d.humanMean),
    ),
    correlate(
      'Old score vs human rating',
      col((d) => d.legacy),
      col((d) => d.humanMean),
    ),
    correlate(
      'New score vs SonarQube quality',
      col((d) => d.score),
      col((d) => d.sonarQuality),
    ),
    correlate(
      'Old score vs SonarQube quality',
      col((d) => d.legacy),
      col((d) => d.sonarQuality),
    ),
    correlate(
      'New score vs SonarQube debt ratio (expect −)',
      col((d) => d.score),
      col((d) => d.sonarDebt),
    ),
    correlate(
      'Human rating vs SonarQube quality (sanity check)',
      col((d) => d.humanMean),
      col((d) => d.sonarQuality),
    ),
  ];
  results.rq1 = rq1Corrs;
  rq1.tables.push({
    caption: 'Rank correlations (higher ρ = better agreement)',
    headers: CORR_HEADERS,
    rows: rq1Corrs.map(corrRow),
  });

  const [newHuman, oldHuman] = rq1Corrs;
  if (Number.isFinite(newHuman.rho) && Number.isFinite(oldHuman.rho)) {
    rq1.paragraphs.push(
      `The density-based score correlates with human judgement at ρ = ${fmt(newHuman.rho, 2)} (${newHuman.strength}), compared with ρ = ${fmt(oldHuman.rho, 2)} (${oldHuman.strength}) for the original average-based formula.`,
    );
  }

  chart(
    rq1,
    'score-vs-human.svg',
    'RepoSage health score vs mean human rating',
    scatterChart(
      data.map((d) => ({
        x: d.humanMean ?? NaN,
        y: d.score ?? NaN,
        group: d.group,
      })),
      {
        title: 'Health score vs human rating',
        xLabel: 'Mean human rating (1–5)',
        yLabel: 'RepoSage health score',
        subtitle: `ρ = ${fmt(newHuman.rho, 2)}`,
      },
    ),
  );
  chart(
    rq1,
    'old-score-vs-human.svg',
    'Original (average-based) score vs mean human rating',
    scatterChart(
      data.map((d) => ({
        x: d.humanMean ?? NaN,
        y: d.legacy ?? NaN,
        group: d.group,
      })),
      {
        title: 'Old score vs human rating',
        xLabel: 'Mean human rating (1–5)',
        yLabel: 'Old health score',
        subtitle: `ρ = ${fmt(oldHuman.rho, 2)}`,
      },
    ),
  );
  chart(
    rq1,
    'score-vs-sonar.svg',
    'RepoSage health score vs SonarQube quality (6 − mean rating)',
    scatterChart(
      data.map((d) => ({
        x: d.sonarQuality ?? NaN,
        y: d.score ?? NaN,
        group: d.group,
      })),
      {
        title: 'Health score vs SonarQube',
        xLabel: 'SonarQube quality (higher = better)',
        yLabel: 'RepoSage health score',
        subtitle: `ρ = ${fmt(rq1Corrs[2].rho, 2)}`,
      },
    ),
  );

  // DECAY sensitivity
  const decays = [1, 2, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100];
  const decayScores = (decay: number) =>
    data.map((d) =>
      d.impact === null
        ? null
        : scoreFromImpact({
            impact: d.impact,
            linesOfCode: d.loc ?? 0,
            hasCritical: d.critical > 0,
            hasSecret: d.secrets > 0,
            decay,
          }),
    );
  const sensitivity = decays.map((decay) => ({
    decay,
    human: correlate(
      '',
      decayScores(decay),
      col((d) => d.humanMean),
    ).rho,
    sonar: correlate(
      '',
      decayScores(decay),
      col((d) => d.sonarQuality),
    ).rho,
  }));
  results.decaySensitivity = sensitivity;
  rq1.tables.push({
    caption: `Sensitivity of the DECAY constant (the product uses ${DEFAULT_DECAY}; it was fixed BEFORE this evaluation)`,
    headers: ['DECAY', 'ρ vs human', 'ρ vs SonarQube'],
    rows: sensitivity.map((s) => [s.decay, fmt(s.human, 3), fmt(s.sonar, 3)]),
  });
  chart(
    rq1,
    'decay-sensitivity.svg',
    'How the choice of DECAY affects agreement',
    lineChart(
      [
        {
          name: 'vs human rating',
          points: sensitivity.map((s) => ({ x: s.decay, y: s.human })),
        },
        {
          name: 'vs SonarQube',
          points: sensitivity.map((s) => ({ x: s.decay, y: s.sonar })),
        },
      ],
      {
        title: 'DECAY sensitivity',
        xLabel: 'DECAY',
        yLabel: 'Spearman ρ',
        highlightX: DEFAULT_DECAY,
      },
    ),
  );

  // ─── RQ2: LLM false-positive triage ────────────────────────────────────────
  const rq2 = section('RQ2 — Can an LLM tell real issues from false alarms?');
  const sample = await prisma.issue.findMany({
    where: { evalSample: true, repository: { ownerId: user.id } },
    select: {
      id: true,
      tool: true,
      filePath: true,
      humanLabel: true,
      humanLabel2: true,
      aiVerdict: true,
      aiConfidence: true,
    },
    orderBy: { evalSampleOrder: 'asc' },
  });
  const labelled = sample.filter(
    (i) =>
      i.humanLabel === 'true_positive' || i.humanLabel === 'false_positive',
  );
  const ablationFile = path.join(OUTPUT_DIR, 'ablation-no-context.json');
  const ablation: Record<string, TriageResult> = fs.existsSync(ablationFile)
    ? JSON.parse(fs.readFileSync(ablationFile, 'utf-8'))
    : {};

  rq2.paragraphs.push(
    `Evaluation sample: ${sample.length} issues; ${sample.filter((i) => i.humanLabel).length} labelled (${labelled.length} as real/false alarm, ${sample.filter((i) => i.humanLabel === 'unsure').length} unsure — excluded). Positive class = "false alarm" (what the triage should detect).`,
  );

  if (labelled.length >= 10) {
    const tools = [...new Set(labelled.map((i) => i.tool))].sort();
    const isFP = (i: (typeof labelled)[number]) =>
      i.humanLabel === 'false_positive';

    rq2.tables.push({
      caption: 'How noisy is each tool? (human labels)',
      headers: ['Tool', 'Labelled', 'False alarms', 'False-alarm rate'],
      rows: tools.map((t) => {
        const rows = labelled.filter((i) => i.tool === t);
        return [
          t,
          rows.length,
          rows.filter(isFP).length,
          pct(rows.filter(isFP).length / rows.length),
        ];
      }),
    });

    const judged = labelled.filter((i) => i.aiVerdict);
    const withCI = (
      items: typeof judged,
      predict: (i: (typeof judged)[number]) => boolean,
    ) => {
      const m = binaryMetrics(items.map(isFP), items.map(predict));
      const stat = (key: 'precision' | 'recall' | 'f1') =>
        bootstrapCI(
          items.length,
          (idx) =>
            binaryMetrics(
              idx.map((k) => isFP(items[k])),
              idx.map((k) => predict(items[k])),
            )[key],
        );
      return {
        ...m,
        ci: {
          precision: stat('precision'),
          recall: stat('recall'),
          f1: stat('f1'),
        },
      };
    };
    const methods: {
      name: string;
      items: typeof judged;
      predict: (i: (typeof judged)[number]) => boolean;
    }[] = [
      {
        name: 'Rule-based baseline (test/example/fixture paths)',
        items: judged,
        predict: (i) => HEURISTIC_FP.test(i.filePath),
      },
      {
        name: 'LLM — rule + message only (ablation)',
        items: judged.filter((i) => ablation[i.id]),
        predict: (i) => ablation[i.id]?.verdict === 'false_positive',
      },
      {
        name: 'LLM — with code context (RepoSage)',
        items: judged,
        predict: (i) => i.aiVerdict === 'false_positive',
      },
      {
        name: `LLM — with code, confidence ≥ ${fpThreshold}`,
        items: judged,
        predict: (i) =>
          i.aiVerdict === 'false_positive' &&
          (i.aiConfidence ?? 0) >= fpThreshold,
      },
    ];
    const metricRows = methods.map((m) => ({
      name: m.name,
      ...withCI(m.items, m.predict),
    }));
    results.rq2 = metricRows;
    const ciText = (v: number, ci: [number, number]) =>
      `${fmt(v, 2)} [${fmt(ci[0], 2)}–${fmt(ci[1], 2)}]`;
    rq2.tables.push({
      caption: 'Detecting false alarms (95% bootstrap CI in brackets)',
      headers: ['Method', 'n', 'Precision', 'Recall', 'F1', 'Accuracy'],
      rows: metricRows.map((m) => [
        m.name,
        m.n,
        ciText(m.precision, m.ci.precision),
        ciText(m.recall, m.ci.recall),
        ciText(m.f1, m.ci.f1),
        pct(m.accuracy),
      ]),
    });

    const main = metricRows[2];
    const noCode = metricRows[1];
    const base = metricRows[0];
    if (Number.isFinite(main.f1)) {
      rq2.paragraphs.push(
        `With code context the LLM detects false alarms with precision ${fmt(main.precision, 2)}, recall ${fmt(main.recall, 2)} and F1 ${fmt(main.f1, 2)} (rule-based baseline F1 ${fmt(base.f1, 2)}; without code F1 ${fmt(noCode.f1, 2)}).`,
      );
    }

    // Confusion matrix
    const verdicts = ['true_positive', 'false_positive', 'uncertain'];
    const matrix = [
      labelled.filter((i) => !isFP(i)),
      labelled.filter(isFP),
    ].map((rows) =>
      verdicts.map((v) => rows.filter((i) => i.aiVerdict === v).length),
    );
    results.confusion = matrix;
    rq2.tables.push({
      caption:
        'Confusion matrix (rows = human label, columns = AI verdict with code)',
      headers: ['Human \\ AI', 'Real problem', 'False alarm', 'Uncertain'],
      rows: [
        ['Real problem', ...matrix[0]],
        ['False alarm', ...matrix[1]],
      ],
    });
    chart(
      rq2,
      'confusion-matrix.svg',
      'Confusion matrix — human label vs AI verdict',
      confusionChart(
        matrix,
        ['Real problem', 'False alarm'],
        ['AI: real', 'AI: false alarm', 'AI: uncertain'],
        {
          title: 'Human label vs AI verdict',
          rowTitle: 'Human label',
          colTitle: 'AI verdict',
        },
      ),
    );

    const uncertain = judged.filter((i) => i.aiVerdict === 'uncertain').length;
    const decided = judged.filter((i) => i.aiVerdict !== 'uncertain');
    const kHumanAi = cohenKappa(
      decided.map((i) => i.humanLabel!),
      decided.map((i) => i.aiVerdict!),
    );
    rq2.paragraphs.push(
      `The AI answered "uncertain" for ${uncertain}/${judged.length} issues (${pct(uncertain / Math.max(judged.length, 1))}). On the rest, agreement with the human label is κ = ${fmt(kHumanAi, 3)} (${kappaStrength(kHumanAi)}).`,
    );

    // Per tool
    const perTool = tools.map((t) => {
      const items = judged.filter((i) => i.tool === t);
      const withCode = binaryMetrics(
        items.map(isFP),
        items.map((i) => i.aiVerdict === 'false_positive'),
      );
      const abl = items.filter((i) => ablation[i.id]);
      const noCtx = binaryMetrics(
        abl.map(isFP),
        abl.map((i) => ablation[i.id].verdict === 'false_positive'),
      );
      return { tool: t, n: items.length, withCode, noCtx };
    });
    results.rq2PerTool = perTool;
    rq2.tables.push({
      caption: 'Per tool (F1 for detecting false alarms)',
      headers: [
        'Tool',
        'n',
        'F1 with code',
        'F1 without code',
        'Accuracy with code',
      ],
      rows: perTool.map((p) => [
        p.tool,
        p.n,
        fmt(p.withCode.f1, 2),
        fmt(p.noCtx.f1, 2),
        pct(p.withCode.accuracy),
      ]),
    });
    chart(
      rq2,
      'f1-per-tool.svg',
      'F1 per tool — with vs without code context',
      barChart(
        tools,
        [
          { name: 'With code', values: perTool.map((p) => p.withCode.f1) },
          { name: 'Without code', values: perTool.map((p) => p.noCtx.f1) },
        ],
        {
          title: 'False-alarm detection F1 per tool',
          xLabel: 'Tool',
          yLabel: 'F1',
          max: 1,
        },
      ),
    );

    // Confidence calibration
    const buckets: [number, number][] = [
      [0, 0.5],
      [0.5, 0.7],
      [0.7, 0.9],
      [0.9, 1.01],
    ];
    rq2.tables.push({
      caption:
        'Is the AI’s confidence meaningful? (accuracy of decided verdicts per confidence band)',
      headers: ['Confidence', 'n', 'Accuracy'],
      rows: buckets.map(([lo, hi]) => {
        const items = decided.filter(
          (i) => (i.aiConfidence ?? 0) >= lo && (i.aiConfidence ?? 0) < hi,
        );
        const correct = items.filter(
          (i) => i.aiVerdict === i.humanLabel,
        ).length;
        return [
          `${lo.toFixed(1)}–${Math.min(hi, 1).toFixed(1)}`,
          items.length,
          items.length ? pct(correct / items.length) : '—',
        ];
      }),
    });
  } else {
    rq2.paragraphs.push(
      '⏳ Not enough labelled issues yet (need ≥ 10; target 300) — label them on the Labelling page.',
    );
  }

  // Inter-rater agreement on labels
  const both = sample.filter((i) => i.humanLabel && i.humanLabel2);
  if (both.length >= 10) {
    const k = cohenKappa(
      both.map((i) => i.humanLabel!),
      both.map((i) => i.humanLabel2!),
    );
    const agree = both.filter((i) => i.humanLabel === i.humanLabel2).length;
    results.labelKappa = { n: both.length, kappa: k };
    rq2.paragraphs.push(
      `Label reliability: on ${both.length} issues labelled by both raters, agreement is ${pct(agree / both.length)}, Cohen's κ = ${fmt(k, 3)} (${kappaStrength(k)}).`,
    );
  } else {
    rq2.paragraphs.push(
      '⏳ Second-rater labels missing (need ≥ 10) — the second person labels using "Labeller 2" on the Labelling page.',
    );
  }

  // ─── RQ3: adjusted score ───────────────────────────────────────────────────
  const rq3 = section(
    'RQ3 — Does removing likely false alarms improve the score?',
  );
  const rq3Corrs = [
    correlate(
      'Original score vs human rating',
      col((d) => d.score),
      col((d) => d.humanMean),
    ),
    correlate(
      'Adjusted score vs human rating',
      col((d) => d.adjusted),
      col((d) => d.humanMean),
    ),
    correlate(
      'Original score vs SonarQube quality',
      col((d) => d.score),
      col((d) => d.sonarQuality),
    ),
    correlate(
      'Adjusted score vs SonarQube quality',
      col((d) => d.adjusted),
      col((d) => d.sonarQuality),
    ),
  ];
  results.rq3 = rq3Corrs;
  rq3.tables.push({
    caption: 'Original vs adjusted score',
    headers: CORR_HEADERS,
    rows: rq3Corrs.map(corrRow),
  });
  const changes = data
    .filter((d) => d.adjusted !== null && d.score !== null)
    .map((d) => d.adjusted! - d.score!);
  rq3.paragraphs.push(
    changes.length
      ? `Adjusted scores exist for ${changes.length} repositories; the average change is ${fmt(mean(changes), 1)} points (max ${fmt(Math.max(...changes), 0)}). Correlation with human rating: ${fmt(rq3Corrs[0].rho, 2)} → ${fmt(rq3Corrs[1].rho, 2)}.`
      : '⏳ No adjusted scores yet — run research:benchmark with --triage.',
  );
  chart(
    rq3,
    'adjusted-vs-human.svg',
    'Adjusted health score vs mean human rating',
    scatterChart(
      data.map((d) => ({
        x: d.humanMean ?? NaN,
        y: d.adjusted ?? NaN,
        group: d.group,
      })),
      {
        title: 'Adjusted score vs human rating',
        xLabel: 'Mean human rating (1–5)',
        yLabel: 'Adjusted health score',
        subtitle: `ρ = ${fmt(rq3Corrs[1].rho, 2)}`,
      },
    ),
  );

  // ─── Performance ───────────────────────────────────────────────────────────
  const perf = section('Performance');
  const timed = data.filter((d) => d.durationMs && d.loc);
  if (timed.length) {
    const toolNames = ['eslint', 'semgrep', 'gitleaks', 'jscpd'];
    const durCorr = correlate(
      'Analysis time vs lines of code',
      timed.map((d) => d.loc),
      timed.map((d) => d.durationMs),
    );
    results.performance = { durationVsLoc: durCorr };
    perf.tables.push({
      caption: 'Analysis time (whole pipeline, including clone)',
      headers: ['Metric', 'Value'],
      rows: [
        ['Repositories', timed.length],
        [
          'Median analysis time',
          `${fmt(median(timed.map((d) => d.durationMs! / 1000)), 1)} s`,
        ],
        [
          'Median time per KLOC',
          `${fmt(median(timed.map((d) => d.durationMs! / 1000 / Math.max(d.loc! / 1000, 1))), 2)} s`,
        ],
        [
          'Largest repository',
          `${fmt(Math.max(...timed.map((d) => d.loc!)) / 1000, 1)} KLOC`,
        ],
        ['Time vs size (Spearman ρ)', fmt(durCorr.rho, 2)],
      ],
    });
    perf.tables.push({
      caption: 'Mean duration per tool (tools run in parallel)',
      headers: ['Tool', 'Mean (s)', 'Median (s)'],
      rows: toolNames.map((t) => {
        const v = timed
          .map((d) => d.tools[t])
          .filter((x) => Number.isFinite(x))
          .map((x) => x / 1000);
        return [t, fmt(mean(v), 1), fmt(median(v), 1)];
      }),
    });
    chart(
      perf,
      'time-vs-size.svg',
      'Analysis time vs repository size',
      scatterChart(
        timed.map((d) => ({ x: d.loc! / 1000, y: d.durationMs! / 1000 })),
        {
          title: 'Analysis time vs size',
          xLabel: 'Lines of code (KLOC)',
          yLabel: 'Analysis time (s)',
        },
      ),
    );

    const triaged = data.filter((d) => d.triageMs && d.triageCalls);
    if (triaged.length) {
      const verifiedCounts = await Promise.all(
        reports.map((r) =>
          prisma.issue.count({
            where: { reportId: r.report.id, aiVerdict: { not: null } },
          }),
        ),
      );
      const totalVerified = verifiedCounts.reduce((a, b) => a + b, 0);
      const totalMs = triaged.reduce((s, d) => s + d.triageMs!, 0);
      const totalCalls = triaged.reduce((s, d) => s + d.triageCalls!, 0);
      perf.tables.push({
        caption: `AI triage cost (model ${triageSettings().model}, ${triageSettings().batchSize} issues per request, free-tier pacing)`,
        headers: ['Metric', 'Value'],
        rows: [
          ['Issues verified (repository triage)', totalVerified],
          ['Gemini requests', totalCalls],
          ['Total triage time', `${fmt(totalMs / 60000, 1)} min`],
          [
            'Average per issue',
            `${fmt(totalMs / 1000 / Math.max(totalVerified, 1), 1)} s`,
          ],
        ],
      });
    }
  } else {
    perf.paragraphs.push('⏳ No timing data yet — run research:benchmark.');
  }

  // ─── Write outputs ─────────────────────────────────────────────────────────
  const chartDir = path.join(OUTPUT_DIR, 'charts');
  for (const [file, svg] of Object.entries(charts))
    writeFile(path.join(chartDir, file), svg);
  writeFile(
    path.join(OUTPUT_DIR, 'results.json'),
    JSON.stringify(
      { generatedAt: new Date().toISOString(), repos: data, ...results },
      null,
      2,
    ),
  );
  writeFile(
    path.join(OUTPUT_DIR, 'repo-scores.csv'),
    toCsv(
      data.map(({ tools, ...d }) => ({
        ...d,
        humanMean: d.humanMean ?? '',
        sonarQuality: d.sonarQuality ?? '',
      })),
    ),
  );
  writeFile(path.join(OUTPUT_DIR, 'results.md'), renderMarkdown());
  writeFile(path.join(OUTPUT_DIR, 'report.html'), renderHtml());

  logger.log(
    'Evaluation written to research/output/ (open report.html in a browser)',
  );
  await app.close();
});

// ─── Renderers ───────────────────────────────────────────────────────────────
function renderMarkdown(): string {
  const out = [
    `# RepoSage — Evaluation results\n\n_Generated ${new Date().toISOString()}_\n`,
  ];
  for (const s of sections) {
    out.push(`## ${s.title}\n`);
    for (const p of s.paragraphs) out.push(`${p}\n`);
    for (const t of s.tables) {
      out.push(`**${t.caption}**\n`);
      out.push(
        `| ${t.headers.join(' | ')} |`,
        `|${t.headers.map(() => '---').join('|')}|`,
      );
      for (const r of t.rows) out.push(`| ${r.join(' | ')} |`);
      out.push('');
    }
    for (const c of s.charts)
      out.push(`![${c.caption}](charts/${c.file})\n\n_${c.caption}_\n`);
  }
  return out.join('\n');
}

function renderHtml(): string {
  const esc = (v: unknown) =>
    String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const body = sections
    .map(
      (s) => `
<section>
  <h2>${esc(s.title)}</h2>
  ${s.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}
  ${s.tables.map((t) => `<table><caption>${esc(t.caption)}</caption><thead><tr>${t.headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`).join('')}
  ${s.charts.map((c) => `<figure>${charts[c.file]}<figcaption>${esc(c.caption)}</figcaption></figure>`).join('')}
</section>`,
    )
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>RepoSage evaluation</title>
<style>
body{font-family:Arial,Helvetica,sans-serif;max-width:900px;margin:40px auto;padding:0 20px;color:#111827;line-height:1.5}
h1{font-size:26px}h2{margin-top:40px;border-bottom:2px solid #e5e7eb;padding-bottom:6px}
table{border-collapse:collapse;width:100%;margin:18px 0;font-size:14px}caption{text-align:left;font-weight:bold;margin-bottom:6px}
th,td{border:1px solid #d1d5db;padding:6px 10px;text-align:left}th{background:#f3f4f6}
figure{margin:24px 0}figure svg{max-width:100%;height:auto;border:1px solid #e5e7eb}figcaption{font-size:13px;color:#4b5563;margin-top:4px}
</style></head><body><h1>RepoSage — Evaluation results</h1><p><em>Generated ${new Date().toISOString()}</em></p>${body}</body></html>`;
}
