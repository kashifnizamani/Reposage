import { AnalysisIssue } from '../types/analysis.types';

export interface AnalysisRunner {
  run(repoPath: string): Promise<AnalysisIssue[]>;
}
