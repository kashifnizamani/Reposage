import { parseCsv, repoKey, toCsv } from './csv.util';
import { barChart, confusionChart, lineChart, scatterChart } from './charts';

describe('csv util', () => {
  it('parses quotes, commas, comments and blank lines', () => {
    const rows = parseCsv('# comment\nrepo,rating\n"a/b, fork",4\n\nc/d,"5"\n');
    expect(rows).toEqual([
      { repo: 'a/b, fork', rating: '4' },
      { repo: 'c/d', rating: '5' },
    ]);
  });

  it('round-trips through toCsv', () => {
    const rows = [{ a: 'x,y', b: 'say "hi"' }];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });

  it('normalises repo identifiers', () => {
    expect(repoKey('https://github.com/OWASP/NodeGoat.git/')).toBe(
      'owasp/nodegoat',
    );
    expect(repoKey('owasp/NodeGoat')).toBe('owasp/nodegoat');
  });
});

describe('charts', () => {
  it('axes always cover the data (no points outside the plot)', () => {
    const svg = scatterChart(
      [
        { x: 1.3, y: 57 },
        { x: 4.67, y: 97 },
      ],
      { title: 'S', xLabel: 'x', yLabel: 'y' },
    );
    const yLabels = [
      ...svg.matchAll(
        /text-anchor="end" font-size="11" fill="#6b7280">([\d.-]+)</g,
      ),
    ].map((m) => Number(m[1]));
    expect(Math.max(...yLabels)).toBeGreaterThanOrEqual(97);
    expect(Math.min(...yLabels)).toBeLessThanOrEqual(57);
  });

  it('produce standalone SVG, also with no data', () => {
    const svgs = [
      scatterChart(
        [
          { x: 1, y: 2 },
          { x: 2, y: 4 },
          { x: 3, y: 5 },
        ],
        { title: 'S', xLabel: 'x', yLabel: 'y' },
      ),
      scatterChart([], { title: 'Empty', xLabel: 'x', yLabel: 'y' }),
      lineChart(
        [
          {
            name: 'a',
            points: [
              { x: 1, y: 0.2 },
              { x: 2, y: 0.5 },
            ],
          },
        ],
        { title: 'L', xLabel: 'x', yLabel: 'y', highlightX: 2 },
      ),
      barChart(['a', 'b'], [{ name: 's', values: [1, 2] }], {
        title: 'B',
        xLabel: 'x',
        yLabel: 'y',
      }),
      confusionChart(
        [
          [5, 1, 0],
          [2, 7, 1],
        ],
        ['r1', 'r2'],
        ['c1', 'c2', 'c3'],
        { title: 'C', rowTitle: 'r', colTitle: 'c' },
      ),
    ];
    for (const svg of svgs) {
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg.trim().endsWith('</svg>')).toBe(true);
      expect(svg).not.toContain('NaN');
    }
  });
});
