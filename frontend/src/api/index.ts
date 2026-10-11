import api from "./axios";
import type {
  Repo,
  RepoDetail,
  AnalysisJob,
  HumanLabel,
  LabellingQueue,
  FixSuggestion,
} from "../types";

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

export async function downloadReport(repoId: string, reportId: string) {
  const { data } = await api.get(
    `/repositories/${repoId}/reports/${reportId}/export`,
  );
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `reposage-${reportId}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export const getActiveJob = (repoId: string): Promise<AnalysisJob | null> =>
  api.get(`/analysis/active/${repoId}`).then((response) => response.data);

// ── AI triage (Batch 4) ───────────────────────────────────────────────────────
export const triageReport = (
  reportId: string,
): Promise<{ message: string; status: string }> =>
  api.post(`/analysis/triage/${reportId}`).then((r) => r.data);

// ── Research: labelling (Batch 4) ─────────────────────────────────────────────
export const getLabellingQueue = (labeler: 1 | 2): Promise<LabellingQueue> =>
  api
    .get("/research/labelling/queue", { params: { labeler } })
    .then((r) => r.data);

export const labelIssue = (
  issueId: string,
  label: HumanLabel,
  labeler: 1 | 2,
): Promise<void> =>
  api
    .patch(`/research/issues/${issueId}/label`, { label, labeler })
    .then((r) => r.data);

/** Research mode (Labelling page) is switched on with RESEARCH_MODE=true in the backend .env. */
export const getResearchStatus = (): Promise<{ enabled: boolean }> =>
  api.get("/research/status").then((r) => r.data);

/** "Show me the fix": saved AI suggestion, or a new one when refresh = true. */
export const getFixSuggestion = (
  issueId: string,
  refresh = false,
): Promise<FixSuggestion> =>
  api
    .post(
      `/repositories/issues/${issueId}/fix`,
      refresh ? { refresh: true } : {},
    )
    .then((r) => r.data);
