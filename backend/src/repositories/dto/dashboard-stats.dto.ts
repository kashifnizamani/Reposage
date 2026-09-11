export class DashboardStatsDto {
  totalRepos: number;
  analyzedRepos: number;
  avgHealthScore: number | null;
  totalIssues: number;
  criticalIssues: number;
  needsAttention: {
    id: string;
    name: string;
    fullName: string;
    healthScore: number;
    totalIssues: number;
    language: string;
  }[];
  recentActivity: {
    id: string;
    repoId: string;
    repoName: string;
    repoFullName: string;
    totalIssues: number;
    healthScore: number | null;
    createdAt: Date;
  }[];
}
