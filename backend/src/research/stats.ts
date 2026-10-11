/**
 * Statistics used in the RepoSage evaluation. Plain TypeScript, no libraries,
 * each function unit-tested against published reference values.
 */

// ─── Random numbers (seeded → reproducible results) ──────────────────────────

/** Mulberry32 PRNG: same seed ⇒ same sequence. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher–Yates shuffle (returns a new array). */
export function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ─── Descriptive ─────────────────────────────────────────────────────────────

export const mean = (xs: number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;

export function median(xs: number[]): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function std(xs: number[]): number {
  if (xs.length < 2) return NaN;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
}

// ─── Correlation ─────────────────────────────────────────────────────────────

/** Ranks with ties given their average rank (1-based). */
export function rank(xs: number[]): number[] {
  const order = xs.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(xs.length);
  let k = 0;
  while (k < order.length) {
    let j = k;
    while (j + 1 < order.length && order[j + 1].v === order[k].v) j++;
    const avg = (k + j) / 2 + 1;
    for (let t = k; t <= j; t++) ranks[order[t].i] = avg;
    k = j + 1;
  }
  return ranks;
}

export function pearson(x: number[], y: number[]): number {
  if (x.length !== y.length || x.length < 2) return NaN;
  const mx = mean(x);
  const my = mean(y);
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < x.length; i++) {
    num += (x[i] - mx) * (y[i] - my);
    dx += (x[i] - mx) ** 2;
    dy += (y[i] - my) ** 2;
  }
  return dx === 0 || dy === 0 ? NaN : num / Math.sqrt(dx * dy);
}

/** Spearman's rank correlation ρ (Pearson on ranks; handles ties). */
export function spearman(x: number[], y: number[]): number {
  return pearson(rank(x), rank(y));
}

/**
 * Two-sided permutation test p-value for a correlation statistic.
 * No normality assumptions — suitable for small samples (n ≈ 30).
 */
export function permutationPValue(
  x: number[],
  y: number[],
  statistic: (a: number[], b: number[]) => number = spearman,
  iterations = 10000,
  seed = 42,
): number {
  const observed = Math.abs(statistic(x, y));
  if (!Number.isFinite(observed)) return NaN;
  const random = seededRandom(seed);
  let extreme = 0;
  for (let i = 0; i < iterations; i++) {
    const value = Math.abs(statistic(x, shuffle(y, random)));
    if (value >= observed - 1e-12) extreme++;
  }
  return (extreme + 1) / (iterations + 1);
}

/** Percentile bootstrap 95% confidence interval for any statistic over indices. */
export function bootstrapCI(
  n: number,
  statistic: (indices: number[]) => number,
  iterations = 2000,
  seed = 42,
): [number, number] {
  const random = seededRandom(seed);
  const values: number[] = [];
  for (let b = 0; b < iterations; b++) {
    const idx = Array.from({ length: n }, () => Math.floor(random() * n));
    const v = statistic(idx);
    if (Number.isFinite(v)) values.push(v);
  }
  if (!values.length) return [NaN, NaN];
  values.sort((a, b) => a - b);
  const at = (q: number) =>
    values[Math.min(values.length - 1, Math.floor(q * values.length))];
  return [at(0.025), at(0.975)];
}

// ─── Agreement ───────────────────────────────────────────────────────────────

/** Cohen's κ for two raters over the same items (categorical labels). */
export function cohenKappa(a: string[], b: string[]): number {
  if (a.length !== b.length || a.length === 0) return NaN;
  const n = a.length;
  const categories = [...new Set([...a, ...b])];
  let observed = 0;
  for (let i = 0; i < n; i++) if (a[i] === b[i]) observed++;
  const po = observed / n;
  let pe = 0;
  for (const c of categories) {
    const pa = a.filter((x) => x === c).length / n;
    const pb = b.filter((x) => x === c).length / n;
    pe += pa * pb;
  }
  return pe === 1 ? 1 : (po - pe) / (1 - pe);
}

/**
 * Intraclass correlation, two-way random effects, absolute agreement
 * (Shrout & Fleiss 1979). matrix[target][rater]; complete data only.
 *   icc21: reliability of ONE rater
 *   icc2k: reliability of the MEAN of k raters (what we use as ground truth)
 */
export function icc2(matrix: number[][]): {
  icc21: number;
  icc2k: number;
  n: number;
  k: number;
} {
  const n = matrix.length;
  const k = n ? matrix[0].length : 0;
  if (n < 2 || k < 2) return { icc21: NaN, icc2k: NaN, n, k };

  const grand = mean(matrix.flat());
  const rowMeans = matrix.map((r) => mean(r));
  const colMeans = Array.from({ length: k }, (_, j) =>
    mean(matrix.map((r) => r[j])),
  );

  const ssRows = k * rowMeans.reduce((s, m) => s + (m - grand) ** 2, 0);
  const ssCols = n * colMeans.reduce((s, m) => s + (m - grand) ** 2, 0);
  const ssTotal = matrix.flat().reduce((s, x) => s + (x - grand) ** 2, 0);
  const ssError = ssTotal - ssRows - ssCols;

  const msr = ssRows / (n - 1);
  const msc = ssCols / (k - 1);
  const mse = ssError / ((n - 1) * (k - 1));

  const icc21 = (msr - mse) / (msr + (k - 1) * mse + (k * (msc - mse)) / n);
  const icc2k = (msr - mse) / (msr + (msc - mse) / n);
  return { icc21, icc2k, n, k };
}

// ─── Classification ──────────────────────────────────────────────────────────

export interface BinaryMetrics {
  tp: number;
  fp: number;
  fn: number;
  tn: number;
  n: number;
  precision: number;
  recall: number;
  f1: number;
  accuracy: number;
}

/** Metrics for predicting the positive class. */
export function binaryMetrics(
  actual: boolean[],
  predicted: boolean[],
): BinaryMetrics {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  for (let i = 0; i < actual.length; i++) {
    if (predicted[i] && actual[i]) tp++;
    else if (predicted[i] && !actual[i]) fp++;
    else if (!predicted[i] && actual[i]) fn++;
    else tn++;
  }
  const precision = tp + fp ? tp / (tp + fp) : NaN;
  const recall = tp + fn ? tp / (tp + fn) : NaN;
  const f1 =
    Number.isFinite(precision) &&
    Number.isFinite(recall) &&
    precision + recall > 0
      ? (2 * precision * recall) / (precision + recall)
      : NaN;
  const n = actual.length;
  return {
    tp,
    fp,
    fn,
    tn,
    n,
    precision,
    recall,
    f1,
    accuracy: n ? (tp + tn) / n : NaN,
  };
}

// ─── Interpretation labels (standard thresholds, cite in the report) ─────────

/** Correlation strength (Cohen-style thresholds on |ρ|). */
export function correlationStrength(r: number): string {
  const a = Math.abs(r);
  if (!Number.isFinite(a)) return 'n/a';
  if (a < 0.1) return 'negligible';
  if (a < 0.3) return 'weak';
  if (a < 0.5) return 'moderate';
  if (a < 0.7) return 'strong';
  return 'very strong';
}

/** Landis & Koch (1977) interpretation of κ. */
export function kappaStrength(k: number): string {
  if (!Number.isFinite(k)) return 'n/a';
  if (k < 0) return 'poor';
  if (k <= 0.2) return 'slight';
  if (k <= 0.4) return 'fair';
  if (k <= 0.6) return 'moderate';
  if (k <= 0.8) return 'substantial';
  return 'almost perfect';
}

/** Koo & Li (2016) interpretation of ICC. */
export function iccStrength(icc: number): string {
  if (!Number.isFinite(icc)) return 'n/a';
  if (icc < 0.5) return 'poor';
  if (icc < 0.75) return 'moderate';
  if (icc < 0.9) return 'good';
  return 'excellent';
}
