// ── Auth ──────────────────────────────────────────────────────────────────────
export interface User {
  id: string;
  username: string;
  githubId: string;
  avatarUrl: string | null;
}

export interface AuthResponse {
  user: User;
  accessToken: string;
}

// ── Repositories ──────────────────────────────────────────────────────────────
export interface Repo {
  id: string;
  name: string;
  fullName: string;
  language: string;
  stars: number;
  forks: number;
  size: number;
}

export interface AiSummaryData {
  executiveSummary: string;
  topPriorities: string[];
  quickWins: string[];
}

export interface RepoIssue {
  id: string;
  tool: string;
  category: string;
  severity: string;
  title: string;
  description: string;
  filePath: string;
  line: number | null;
  column: number | null;
  endLine: number | null;
  relatedFile: string | null;
  ruleId: string | null;
  status: "open" | "acknowledged" | "wont_fix" | "fixed";
  statusNote: string | null;
  statusUpdatedAt: string | null;
}

export interface LatestReport {
  id: string;
  createdAt: string;
  totalIssues: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  securityCount: number;
  codeQualityCount: number;
  secretsCount: number;
  duplicationCount: number;
  aiStatus: "none" | "pending" | "ready" | "failed";
  aiSummary: AiSummaryData | null;
  issues: RepoIssue[];
}

export interface RepoDetail extends Repo {
  owner: string;
  healthScore: number | null;
  lastAnalyzed: string | null;
  isExternal: boolean;
  latestReport: LatestReport | null;
}

// ── Analysis ──────────────────────────────────────────────────────────────────
export type IssueSeverity = "low" | "medium" | "high" | "critical";
export type IssueCategory =
  | "security"
  | "code_quality"
  | "secrets"
  | "duplication";
export type AnalysisTool = "eslint" | "semgrep" | "gitleaks" | "jscpd";
export type JobStatus =
  | "pending"
  | "cloning"
  | "running"
  | "completed"
  | "failed";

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
  relatedFile?: string;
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

export interface HealthInfo {
  score: number;
  grade: string;
}

export interface AnalysisResponse {
  repository: string;
  branch: string;
  analyzedAt: string;
  summary: AnalysisSummary;
  health: HealthInfo;
  issues: AnalysisIssue[];
}

export interface AnalysisJob {
  jobId: string;
  status: JobStatus;
  step: string;
  error?: string;
}
