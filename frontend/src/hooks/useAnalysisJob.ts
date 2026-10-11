import { useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  startPublicAnalysis,
  startAuthAnalysis,
  pollJob,
  getActiveJob,
} from "../api";
import type { AnalysisJob } from "../types";

// ── Guest: start from URL, poll until done ────────────────────────────────────
export function useGuestAnalysis() {
  const [jobId, setJobId] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (repoUrl: string) => startPublicAnalysis(repoUrl),
    onSuccess: (job) => setJobId(job.jobId),
  });

  const poll = useQuery({
    queryKey: ["job", jobId],
    queryFn: () => pollJob(jobId!),
    enabled: !!jobId,
    refetchInterval: (query) => {
      if (query.state.error) return false;
      const status = query.state.data?.status;
      if (status === "completed" || status === "failed") return false;
      return 3000;
    },
  });

  const reset = () => {
    setJobId(null);
    mutation.reset();
  };

  return {
    start: mutation.mutate,
    isStarting: mutation.isPending,
    startError: mutation.error,
    pollError: poll.error,
    jobId,
    job: poll.data ?? null,
    isPolling: poll.isFetching,
    reset,
  };
}

// ── Authenticated: poll job for progress, then read results from DB ───────────
export function useAuthAnalysis(repoId: string) {
  const queryClient = useQueryClient();
  const [jobId, setJobId] = useState<string | null>(null);
  const active = useQuery({
    queryKey: ["active-analysis", repoId],
    queryFn: () => getActiveJob(repoId),
    enabled: !!repoId && !jobId,
  });
  useEffect(() => {
    if (active.data?.jobId) setJobId(active.data.jobId);
  }, [active.data?.jobId]);

  const mutation = useMutation({
    mutationFn: ({ owner, repo }: { owner: string; repo: string }) =>
      startAuthAnalysis(owner, repo, repoId),
    onSuccess: (job) => setJobId(job.jobId),
  });

  const poll = useQuery({
    queryKey: ["job", jobId],
    queryFn: () => pollJob(jobId!),
    enabled: !!jobId,
    refetchInterval: (query) => {
      if (query.state.error) return false;
      const status = query.state.data?.status;
      if (status === "completed" || status === "failed") return false;
      return 2000;
    },
  });

  useEffect(() => {
    if (poll.data?.status !== "completed") return;
    for (const queryKey of [
      ["repo", repoId],
      ["repo-diff", repoId],
      ["repo-history", repoId],
      ["dashboard-stats"],
      ["global-issues"],
    ]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  }, [poll.data?.status, repoId, queryClient]);

  const reset = () => {
    setJobId(null);
    mutation.reset();
  };

  return {
    start: mutation.mutate,
    isStarting: mutation.isPending,
    startError: mutation.error,
    pollError: poll.error,
    jobId,
    job: poll.data ?? null,
    reset,
  };
}
