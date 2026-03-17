export type IssueSeverity = 'low' | 'medium' | 'high' | 'critical';

export type IssueCategory =
  | 'security'
  | 'code_quality'
  | 'secrets'
  | 'duplication';

export type AnalysisTool = 'eslint' | 'semgrep' | 'gitleaks' | 'jscpd';

export interface AnalysisIssue {
  id: string;

  tool: AnalysisTool;
  category: IssueCategory;
  severity: IssueSeverity;

  title: string;
  description: string;

  filePath: string;
  line?: number;
  column?: number;
  endLine?: number;

  relatedFile?: string; // for duplication

  ruleId?: string;
}

export interface AnalysisSummary {
  totalIssues: number;

  bySeverity: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };

  byCategory: {
    security: number;
    code_quality: number;
    secrets: number;
    duplication: number;
  };
}

export interface AnalysisResponse {
  repository: string;
  branch: string;
  analyzedAt: Date;

  summary: AnalysisSummary;
  issues: AnalysisIssue[];
}
