import api from "./axios";
import type { Repo, RepoDetail, AnalysisJob } from "../types";

// ── Repositories ──────────────────────────────────────────────────────────────
export const getUserRepos = (userId: string): Promise<Repo[]> =>
  api.get(`/repositories/user/${userId}`).then((r) => r.data);

export const getRepoDetail = (repoId: string): Promise<RepoDetail> =>
  api.get(`/repositories/${repoId}`).then((r) => r.data);

export const getGlobalIssues = (params: {
  repoId?: string;
  severity?: string;
  category?: string;
  tool?: string;
  page?: number;
}): Promise<{
  issues: any[];
  total: number;
  page: number;
  totalPages: number;
}> => api.get("/repositories/issues/global", { params }).then((r) => r.data);

export const getRepoHistory = (repoId: string): Promise<any[]> =>
  api.get(`/repositories/${repoId}/history`).then((r) => r.data);

// ── Analysis — guest flow ─────────────────────────────────────────────────────
export const startPublicAnalysis = (repoUrl: string): Promise<AnalysisJob> =>
  api.post("/analysis/public", { repoUrl }).then((r) => r.data);

export const updateIssueStatus = (
  issueId: string,
  status: string,
  note?: string,
): Promise<any> =>
  api
    .patch(`/repositories/issues/${issueId}/status`, { status, note })
    .then((r) => r.data);

// ── Analysis — authenticated flow ─────────────────────────────────────────────
export const startAuthAnalysis = (
  owner: string,
  repo: string,
  repositoryId: string,
): Promise<AnalysisJob> =>
  api.post("/analysis/run", { owner, repo, repositoryId }).then((r) => r.data);
export const addExternalRepo = (
  repoUrl: string,
): Promise<{
  repositoryId: string;
  jobId: string;
  status: string;
  step: string;
}> => api.post("/repositories/external", { repoUrl }).then((r) => r.data);

export const generateSummary = (reportId: string): Promise<void> =>
  api.post(`/analysis/summarize/${reportId}`).then((r) => r.data);

// ── Poll job status ────────────────────────────────────────────────────────────
export const pollJob = (jobId: string): Promise<AnalysisJob> =>
  api.get(`/analysis/jobs/${jobId}`).then((r) => r.data);

export const getChatSessions = (repositoryId: string): Promise<any[]> =>
  api.get(`/chat/${repositoryId}/sessions`).then((r) => r.data);

export const getSessionMessages = (sessionId: string): Promise<any[]> =>
  api.get(`/chat/sessions/${sessionId}/messages`).then((r) => r.data);
export const getDashboardStats = (): Promise<any> =>
  api.get("/repositories/dashboard-stats").then((r) => r.data);

export const getAnalysisDiff = (repoId: string): Promise<any> =>
  api.get(`/repositories/${repoId}/diff`).then((r) => r.data);

export const sendChatMessage = (
  repositoryId: string,
  message: string,
  repoName: string,
  sessionId?: string,
): Promise<{ reply: string; sessionId: string; sources: any[] }> =>
  api
    .post(`/chat/${repositoryId}`, { message, repoName, sessionId })
    .then((r) => r.data);
