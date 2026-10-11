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
  sourceUrl?: string | null;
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
  // Batch 4: code context + AI triage
  snippet?: string | null;
  snippetStartLine?: number | null;
  aiVerdict?: AiVerdict | null;
  aiConfidence?: number | null;
  aiReason?: string | null;
  aiFix?: string | null;
  // Saved AI fix suggestion ("Show me the fix")
  fixSuggestion?: FixSuggestion | null;
}

/** AI fix suggestion for one issue (see FixSuggestionPanel). */
export interface FixSuggestion {
  summary: string;
  whyItMatters: string;
  steps: string[];
  /** Real lines from the repository (taken by RepoSage, not by the AI). */
  originalCode: string | null;
  originalStartLine: number | null;
  fixedCode: string | null;
  changes: string[];
  caution: string;
  language: string;
  model: string;
  generatedAt: string;
}

export type AiVerdict = "true_positive" | "false_positive" | "uncertain";
export type TriageStatus = "none" | "running" | "completed" | "failed";
export type HumanLabel = "true_positive" | "false_positive" | "unsure";

/** An issue as shown on the Labelling page (AI verdict deliberately absent). */
export interface LabellingIssue {
  id: string;
  tool: string;
  category: string;
  severity: string;
  title: string;
  ruleId: string | null;
  description: string;
  filePath: string;
  line: number | null;
  endLine: number | null;
  relatedFile: string | null;
  snippet: string | null;
  snippetStartLine: number | null;
  evalSampleOrder: number | null;
  repository: string;
}

export interface LabellingQueue {
  labeler: 1 | 2;
  total: number;
  labeled: number;
  issues: LabellingIssue[];
}

export interface ScanMetadata {
  versions?: Record<string, string>;
  rulesets?: Record<string, string>;
  complete: boolean;
  /** Scanners that could not run; their categories are missing from the score. */
  failedTools?: { tool: string; reason: string }[];
  /** Source files per language found in the repository. */
  languages?: Record<string, number>;
  /** Languages whose code quality was / was not checked (ESLint, Ruff). */
  codeQualityCoverage?: {
    checked: string[];
    notChecked: { language: string; files: number }[];
  };
  durationMs: number;
  tools: string[];
  limitations: string[];
  categoryScores: Record<string, number>;
}

export interface LatestReport {
  commitSha?: string | null;
  branch?: string | null;
  linesOfCode?: number | null;
  scoringVersion?: string | null;
  scanMetadata?: ScanMetadata | null;
  embeddingStatus: "none" | "pending" | "ready" | "failed";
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
  triageStatus?: TriageStatus;
  triageError?: string | null;
  adjustedScore?: number | null;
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
  "security" | "code_quality" | "secrets" | "duplication";
export type AnalysisTool = "eslint" | "ruff" | "semgrep" | "gitleaks" | "jscpd";
export type JobStatus =
  "pending" | "cloning" | "running" | "completed" | "failed";

export interface AnalysisIssue {
  sourceUrl?: string | null;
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
  commitSha?: string;
  linesOfCode?: number;
  scoringVersion?: string;
  scanMetadata?: ScanMetadata;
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
  result?: AnalysisResponse;
}
