/**
 * Tiny SVG chart generator for the evaluation report (no dependencies).
 * Charts are white-background, print-friendly and can be pasted into Word.
 */

const W = 640;
const H = 420;
const M = { top: 70, right: 30, bottom: 60, left: 70 };
const PALETTE = [
  '#2563eb',
  '#dc2626',
  '#16a34a',
  '#d97706',
  '#7c3aed',
  '#0891b2',
  '#db2777',
];

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step =
    [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  // Always cover the data: first tick ≤ min, last tick ≥ max
  const ticks: number[] = [];
  let v = Math.floor(min / step + 1e-9) * step;
  for (let guard = 0; guard < 100; guard++, v += step) {
    ticks.push(Math.round(v * 1e6) / 1e6);
    if (v >= max - step * 1e-9) break;
  }
  return ticks;
}

function frame(
  title: string,
  xLabel: string,
  yLabel: string,
  body: string,
): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, Helvetica, sans-serif">
<rect width="${W}" height="${H}" fill="#ffffff"/>
<text x="${W / 2}" y="28" text-anchor="middle" font-size="16" font-weight="bold" fill="#111827">${esc(title)}</text>
<text x="${W / 2}" y="${H - 14}" text-anchor="middle" font-size="13" fill="#374151">${esc(xLabel)}</text>
<text transform="translate(18 ${H / 2}) rotate(-90)" text-anchor="middle" font-size="13" fill="#374151">${esc(yLabel)}</text>
${body}
</svg>`;
}

function axes(
  xTicks: number[],
  yTicks: number[],
  sx: (v: number) => number,
  sy: (v: number) => number,
  xFormat: (v: number) => string = String,
): string {
  const parts: string[] = [];
  for (const t of yTicks) {
    parts.push(
      `<line x1="${M.left}" x2="${W - M.right}" y1="${sy(t)}" y2="${sy(t)}" stroke="#e5e7eb"/>`,
      `<text x="${M.left - 8}" y="${sy(t) + 4}" text-anchor="end" font-size="11" fill="#6b7280">${t}</text>`,
    );
  }
  for (const t of xTicks) {
    parts.push(
      `<line x1="${sx(t)}" x2="${sx(t)}" y1="${H - M.bottom}" y2="${H - M.bottom + 5}" stroke="#9ca3af"/>`,
      `<text x="${sx(t)}" y="${H - M.bottom + 18}" text-anchor="middle" font-size="11" fill="#6b7280">${esc(xFormat(t))}</text>`,
    );
  }
  parts.push(
    `<line x1="${M.left}" x2="${W - M.right}" y1="${H - M.bottom}" y2="${H - M.bottom}" stroke="#6b7280"/>`,
    `<line x1="${M.left}" x2="${M.left}" y1="${M.top}" y2="${H - M.bottom}" stroke="#6b7280"/>`,
  );
  return parts.join('\n');
}

function legend(names: string[]): string {
  return names
    .map(
      (n, i) =>
        `<rect x="${M.left + 10 + i * 130}" y="40" width="10" height="10" fill="${PALETTE[i % PALETTE.length]}"/>` +
        `<text x="${M.left + 25 + i * 130}" y="49" font-size="11" fill="#374151">${esc(n)}</text>`,
    )
    .join('\n');
}

export interface ScatterPoint {
  x: number;
  y: number;
  group?: string;
}

/** Scatter plot with an optional least-squares trend line and group colours. */
export function scatterChart(
  points: ScatterPoint[],
  opts: {
    title: string;
    xLabel: string;
    yLabel: string;
    trend?: boolean;
    subtitle?: string;
  },
): string {
  const pts = points.filter(
    (p) => Number.isFinite(p.x) && Number.isFinite(p.y),
  );
  if (!pts.length)
    return frame(
      opts.title,
      opts.xLabel,
      opts.yLabel,
      '<text x="320" y="210" text-anchor="middle" fill="#9ca3af">No data yet</text>',
    );

  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const xTicks = niceTicks(Math.min(...xs), Math.max(...xs));
  const yTicks = niceTicks(Math.min(...ys), Math.max(...ys));
  const [x0, x1] = [xTicks[0], xTicks[xTicks.length - 1]];
  const [y0, y1] = [yTicks[0], yTicks[yTicks.length - 1]];
  const sx = (v: number) =>
    M.left + ((v - x0) / (x1 - x0 || 1)) * (W - M.left - M.right);
  const sy = (v: number) =>
    H - M.bottom - ((v - y0) / (y1 - y0 || 1)) * (H - M.top - M.bottom);

  const groups = [...new Set(pts.map((p) => p.group ?? ''))];
  const color = (g?: string) =>
    PALETTE[Math.max(0, groups.indexOf(g ?? '')) % PALETTE.length];

  let trend = '';
  if (opts.trend !== false && pts.length > 2) {
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    const sxy = pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0);
    const sxx = pts.reduce((s, p) => s + (p.x - mx) ** 2, 0);
    if (sxx > 0) {
      const b = sxy / sxx;
      const a = my - b * mx;
      trend = `<line x1="${sx(x0)}" y1="${sy(a + b * x0)}" x2="${sx(x1)}" y2="${sy(a + b * x1)}" stroke="#9ca3af" stroke-dasharray="6 4" stroke-width="1.5"/>`;
    }
  }

  const dots = pts
    .map(
      (p) =>
        `<circle cx="${sx(p.x)}" cy="${sy(p.y)}" r="5" fill="${color(p.group)}" fill-opacity="0.8" stroke="#fff"/>`,
    )
    .join('\n');
  const sub = opts.subtitle
    ? `<text x="${W - M.right}" y="${M.top + 4}" text-anchor="end" font-size="12" fill="#374151">${esc(opts.subtitle)}</text>`
    : '';

  return frame(
    opts.title,
    opts.xLabel,
    opts.yLabel,
    `<clipPath id="plot"><rect x="${M.left}" y="${M.top}" width="${W - M.left - M.right}" height="${H - M.top - M.bottom}"/></clipPath>` +
      axes(xTicks, yTicks, sx, sy) +
      `<g clip-path="url(#plot)">${trend}</g>` +
      dots +
      (groups.length > 1 || groups[0] ? legend(groups) : '') +
      sub,
  );
}

/** Line chart (e.g. DECAY sensitivity). */
export function lineChart(
  series: { name: string; points: { x: number; y: number }[] }[],
  opts: { title: string; xLabel: string; yLabel: string; highlightX?: number },
): string {
  const all = series
    .flatMap((s) => s.points)
    .filter((p) => Number.isFinite(p.y));
  if (!all.length)
    return frame(
      opts.title,
      opts.xLabel,
      opts.yLabel,
      '<text x="320" y="210" text-anchor="middle" fill="#9ca3af">No data yet</text>',
    );

  const xTicks = niceTicks(
    Math.min(...all.map((p) => p.x)),
    Math.max(...all.map((p) => p.x)),
  );
  const yTicks = niceTicks(
    Math.min(0, ...all.map((p) => p.y)),
    Math.max(...all.map((p) => p.y)),
  );
  const [x0, x1] = [xTicks[0], xTicks[xTicks.length - 1]];
  const [y0, y1] = [yTicks[0], yTicks[yTicks.length - 1]];
  const sx = (v: number) =>
    M.left + ((v - x0) / (x1 - x0 || 1)) * (W - M.left - M.right);
  const sy = (v: number) =>
    H - M.bottom - ((v - y0) / (y1 - y0 || 1)) * (H - M.top - M.bottom);

  const lines = series
    .map((s, i) => {
      const pts = s.points.filter((p) => Number.isFinite(p.y));
      const d = pts
        .map((p, j) => `${j ? 'L' : 'M'}${sx(p.x)},${sy(p.y)}`)
        .join(' ');
      const c = PALETTE[i % PALETTE.length];
      return (
        `<path d="${d}" fill="none" stroke="${c}" stroke-width="2.5"/>` +
        pts
          .map(
            (p) =>
              `<circle cx="${sx(p.x)}" cy="${sy(p.y)}" r="3.5" fill="${c}"/>`,
          )
          .join('')
      );
    })
    .join('\n');

  const marker =
    opts.highlightX !== undefined
      ? `<line x1="${sx(opts.highlightX)}" x2="${sx(opts.highlightX)}" y1="${M.top}" y2="${H - M.bottom}" stroke="#111827" stroke-dasharray="3 3"/>` +
        `<text x="${sx(opts.highlightX) + 4}" y="${M.top + 12}" font-size="11" fill="#111827">chosen</text>`
      : '';

  return frame(
    opts.title,
    opts.xLabel,
    opts.yLabel,
    axes(xTicks, yTicks, sx, sy) +
      marker +
      lines +
      legend(series.map((s) => s.name)),
  );
}

/** Grouped bar chart. values[seriesIndex][categoryIndex] */
export function barChart(
  categories: string[],
  series: { name: string; values: number[] }[],
  opts: {
    title: string;
    xLabel: string;
    yLabel: string;
    max?: number;
    decimals?: number;
  },
): string {
  const vals = series.flatMap((s) => s.values).filter(Number.isFinite);
  if (!vals.length)
    return frame(
      opts.title,
      opts.xLabel,
      opts.yLabel,
      '<text x="320" y="210" text-anchor="middle" fill="#9ca3af">No data yet</text>',
    );

  const yTicks = niceTicks(0, opts.max ?? Math.max(...vals));
  const y1 = yTicks[yTicks.length - 1];
  const sy = (v: number) =>
    H - M.bottom - (v / (y1 || 1)) * (H - M.top - M.bottom);
  const plotW = W - M.left - M.right;
  const groupW = plotW / categories.length;
  const barW = (groupW * 0.75) / series.length;
  const d = opts.decimals ?? 2;

  const parts: string[] = [];
  for (const t of yTicks) {
    parts.push(
      `<line x1="${M.left}" x2="${W - M.right}" y1="${sy(t)}" y2="${sy(t)}" stroke="#e5e7eb"/>`,
      `<text x="${M.left - 8}" y="${sy(t) + 4}" text-anchor="end" font-size="11" fill="#6b7280">${t}</text>`,
    );
  }
  categories.forEach((cat, ci) => {
    const gx = M.left + ci * groupW + groupW * 0.125;
    series.forEach((s, si) => {
      const v = s.values[ci];
      if (!Number.isFinite(v)) return;
      const x = gx + si * barW;
      parts.push(
        `<rect x="${x}" y="${sy(v)}" width="${barW - 2}" height="${H - M.bottom - sy(v)}" fill="${PALETTE[si % PALETTE.length]}"/>`,
        `<text x="${x + barW / 2 - 1}" y="${sy(v) - 4}" text-anchor="middle" font-size="10" fill="#374151">${v.toFixed(d)}</text>`,
      );
    });
    parts.push(
      `<text x="${M.left + ci * groupW + groupW / 2}" y="${H - M.bottom + 18}" text-anchor="middle" font-size="11" fill="#374151">${esc(cat)}</text>`,
    );
  });
  parts.push(
    `<line x1="${M.left}" x2="${W - M.right}" y1="${H - M.bottom}" y2="${H - M.bottom}" stroke="#6b7280"/>`,
  );

  return frame(
    opts.title,
    opts.xLabel,
    opts.yLabel,
    parts.join('\n') +
      (series.length > 1 ? legend(series.map((s) => s.name)) : ''),
  );
}

/** Confusion-matrix heat map. matrix[row][col] = count */
export function confusionChart(
  matrix: number[][],
  rowLabels: string[],
  colLabels: string[],
  opts: { title: string; rowTitle: string; colTitle: string },
): string {
  const max = Math.max(1, ...matrix.flat());
  const cellW = (W - M.left - M.right - 60) / colLabels.length;
  const cellH = (H - M.top - M.bottom - 20) / rowLabels.length;
  const ox = M.left + 60;
  const oy = M.top + 20;

  const parts: string[] = [];
  colLabels.forEach((c, j) =>
    parts.push(
      `<text x="${ox + j * cellW + cellW / 2}" y="${oy - 6}" text-anchor="middle" font-size="12" fill="#374151">${esc(c)}</text>`,
    ),
  );
  rowLabels.forEach((r, i) => {
    parts.push(
      `<text x="${ox - 8}" y="${oy + i * cellH + cellH / 2 + 4}" text-anchor="end" font-size="12" fill="#374151">${esc(r)}</text>`,
    );
    colLabels.forEach((_, j) => {
      const v = matrix[i]?.[j] ?? 0;
      const alpha = 0.1 + 0.85 * (v / max);
      parts.push(
        `<rect x="${ox + j * cellW}" y="${oy + i * cellH}" width="${cellW - 3}" height="${cellH - 3}" fill="#2563eb" fill-opacity="${alpha.toFixed(2)}"/>`,
        `<text x="${ox + j * cellW + cellW / 2}" y="${oy + i * cellH + cellH / 2 + 6}" text-anchor="middle" font-size="18" font-weight="bold" fill="${alpha > 0.55 ? '#fff' : '#111827'}">${v}</text>`,
      );
    });
  });
  return frame(opts.title, opts.colTitle, opts.rowTitle, parts.join('\n'));
}
