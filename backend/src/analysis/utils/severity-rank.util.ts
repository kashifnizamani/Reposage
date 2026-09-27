/**
 * Numeric severity order used for DB sorting.
 * 0 = most severe. Stored in Issue.severityRank so Postgres can ORDER BY it
 * (sorting the text column gave critical, high, LOW, MEDIUM).
 */
const RANK: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export function severityRank(severity: string | null | undefined): number {
  return RANK[(severity ?? '').toLowerCase()] ?? 3;
}
