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
