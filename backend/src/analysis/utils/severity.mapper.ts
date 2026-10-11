import { IssueSeverity } from '../types/analysis.types';

export function mapEslintSeverity(severity: number): IssueSeverity {
  if (severity === 2) return 'medium';
  if (severity === 1) return 'low';
  return 'low';
}

export function mapSemgrepSeverity(severity: string): IssueSeverity {
  switch (severity?.toLowerCase()) {
    case 'error':
      return 'high';
    case 'warning':
      return 'medium';
    case 'info':
      return 'low';
    default:
      return 'high';
  }
}

export function mapGitleaksSeverity(severity: string): IssueSeverity {
  switch (severity?.toLowerCase()) {
    case 'critical':
      return 'critical';
    case 'high':
      return 'high';
    case 'medium':
      return 'medium';
    case 'low':
      return 'low';
    default:
      return 'high';
  }
}

export function mapDuplicationSeverity(): IssueSeverity {
  return 'low';
}

/**
 * Ruff (Python). Syntax errors stop the program from running at all → high.
 * Likely bugs (undefined names, redefinitions, bare except, bugbear rules) → medium.
 * Clean-up issues (unused imports/variables, style comparisons) → low.
 */
export function mapRuffSeverity(
  code: string | null | undefined,
): IssueSeverity {
  const c = (code ?? '').toUpperCase();
  if (!c || c === 'INVALID-SYNTAX' || c.startsWith('E9')) return 'high';
  if (/^F8(1|2)\d/.test(c) || c.startsWith('B') || c === 'E722')
    return 'medium';
  return 'low';
}
