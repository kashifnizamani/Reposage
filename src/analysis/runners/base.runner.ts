import { AnalysisIssue } from '../dto/analysis-issue.dto';

export interface AnalysisRunner {
  run(repoPath: string): Promise<AnalysisIssue[]>;
}
