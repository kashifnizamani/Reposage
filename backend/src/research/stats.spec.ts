import {
  binaryMetrics,
  bootstrapCI,
  cohenKappa,
  icc2,
  iccStrength,
  kappaStrength,
  mean,
  median,
  pearson,
  permutationPValue,
  rank,
  seededRandom,
  shuffle,
  spearman,
} from './stats';

describe('research statistics', () => {
  it('rank gives ties their average rank', () => {
    expect(rank([10, 20, 20, 30])).toEqual([1, 2.5, 2.5, 4]);
  });

  it('pearson / spearman on perfect relationships', () => {
    expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1);
    // monotonic but not linear: Spearman = 1, Pearson < 1
    const x = [1, 2, 3, 4, 5];
    const y = x.map((v) => v ** 3);
    expect(spearman(x, y)).toBeCloseTo(1);
    expect(pearson(x, y)).toBeLessThan(1);
    expect(spearman(x, [...y].reverse())).toBeCloseTo(-1);
  });

  it('spearman matches a textbook example (ρ = −0.1758)', () => {
    // Wikipedia "Spearman's rank correlation coefficient" IQ vs TV hours example
    const iq = [106, 100, 86, 101, 99, 103, 97, 113, 112, 110];
    const tv = [7, 27, 2, 50, 28, 29, 20, 12, 6, 17];
    expect(spearman(iq, tv)).toBeCloseTo(-0.1758, 3);
  });

  it('permutation p-value: tiny for a perfect correlation, large for noise', () => {
    const x = Array.from({ length: 20 }, (_, i) => i);
    expect(permutationPValue(x, x, spearman, 2000)).toBeLessThan(0.01);
    const random = seededRandom(1);
    const noise = x.map(() => random());
    expect(permutationPValue(x, noise, spearman, 2000)).toBeGreaterThan(0.05);
  });

  it('cohenKappa matches a textbook example (κ = 0.4)', () => {
    // Wikipedia "Cohen's kappa" example: 20 yes/yes, 5 yes/no, 10 no/yes, 15 no/no
    const a = [
      ...Array(20).fill('Y'),
      ...Array(5).fill('Y'),
      ...Array(10).fill('N'),
      ...Array(15).fill('N'),
    ];
    const b = [
      ...Array(20).fill('Y'),
      ...Array(5).fill('N'),
      ...Array(10).fill('Y'),
      ...Array(15).fill('N'),
    ];
    expect(cohenKappa(a, b)).toBeCloseTo(0.4, 5);
    expect(kappaStrength(0.4)).toBe('fair');
  });

  it('icc2 matches Shrout & Fleiss (1979): ICC(2,1)=0.29, ICC(2,4)=0.62', () => {
    const data = [
      [9, 2, 5, 8],
      [6, 1, 3, 2],
      [8, 4, 6, 8],
      [7, 1, 2, 6],
      [10, 5, 6, 9],
      [6, 2, 4, 7],
    ];
    const { icc21, icc2k } = icc2(data);
    expect(icc21).toBeCloseTo(0.29, 2);
    expect(icc2k).toBeCloseTo(0.62, 2);
    expect(iccStrength(icc2k)).toBe('moderate');
  });

  it('binaryMetrics', () => {
    const actual = [true, true, true, false, false, false];
    const predicted = [true, true, false, true, false, false];
    const m = binaryMetrics(actual, predicted);
    expect(m).toMatchObject({ tp: 2, fp: 1, fn: 1, tn: 2 });
    expect(m.precision).toBeCloseTo(2 / 3);
    expect(m.recall).toBeCloseTo(2 / 3);
    expect(m.f1).toBeCloseTo(2 / 3);
  });

  it('seeded randomness is reproducible', () => {
    expect(shuffle([1, 2, 3, 4, 5], seededRandom(7))).toEqual(
      shuffle([1, 2, 3, 4, 5], seededRandom(7)),
    );
  });

  it('bootstrapCI brackets the statistic', () => {
    const xs = Array.from({ length: 50 }, (_, i) => i);
    const [lo, hi] = bootstrapCI(xs.length, (idx) =>
      mean(idx.map((i) => xs[i])),
    );
    expect(lo).toBeLessThan(24.5);
    expect(hi).toBeGreaterThan(24.5);
    expect(median([3, 1, 2])).toBe(2);
  });
});
