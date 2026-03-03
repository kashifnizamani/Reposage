export interface ToolIssue {
  filePath: string;
  line: number;
  column?: number;
  ruleId?: string;
  message: string;
  severity: 'error' | 'warning';
  source: 'eslint';
}

export interface ToolResponse {
  status: 'success' | 'error' | 'not_configured';
  issues: ToolIssue[];
  errorMessage?: string;
}
