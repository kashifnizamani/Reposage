export type IssueSeverity = 'low' | 'medium' | 'high' | 'critical';

export type IssueCategory =
  'security' | 'code_quality' | 'secrets' | 'duplication';

export type AnalysisTool = 'eslint' | 'ruff' | 'semgrep' | 'gitleaks' | 'jscpd';
