import api from "./axios";
import type { Repo, RepoDetail, AnalysisJob } from "../types";

// ── Repositories ──────────────────────────────────────────────────────────────
export const getUserRepos = (userId: string): Promise<Repo[]> =>
  api.get(`/repositories/user/${userId}`).then((r) => r.data);

export const getRepoDetail = (repoId: string): Promise<RepoDetail> =>
  api.get(`/repositories/${repoId}`).then((r) => r.data);

// ── Analysis — guest flow ─────────────────────────────────────────────────────
export const startPublicAnalysis = (repoUrl: string): Promise<AnalysisJob> =>
  api.post("/analysis/public", { repoUrl }).then((r) => r.data);

// ── Analysis — authenticated flow ─────────────────────────────────────────────
export const startAuthAnalysis = (
  owner: string,
  repo: string,
  repositoryId: string,
): Promise<AnalysisJob> =>
  api.post("/analysis/run", { owner, repo, repositoryId }).then((r) => r.data);

export const generateSummary = (reportId: string): Promise<void> =>
  api.post(`/analysis/summarize/${reportId}`).then((r) => r.data);

// ── Poll job status ────────────────────────────────────────────────────────────
export const pollJob = (jobId: string): Promise<AnalysisJob> =>
  api.get(`/analysis/jobs/${jobId}`).then((r) => r.data);

export const sendChatMessage = (
  repositoryId: string,
  message: string,
  history: { role: "user" | "model"; content: string }[],
  repoName: string,
): Promise<{ reply: string; sources: any[] }> =>
  api
    .post(`/chat/${repositoryId}`, { message, history, repoName })
    .then((r) => r.data);
