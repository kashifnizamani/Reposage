import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { startPublicAnalysis, startAuthAnalysis, pollJob } from '../api'
import type { AnalysisJob } from '../types'

// ── Guest: start from URL, poll until done ────────────────────────────────────
export function useGuestAnalysis() {
  const [jobId, setJobId] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: (repoUrl: string) => startPublicAnalysis(repoUrl),
    onSuccess: (job) => setJobId(job.jobId),
  })

  const poll = useQuery({
    queryKey: ['job', jobId],
    queryFn: () => pollJob(jobId!),
    enabled: !!jobId,
    refetchInterval: (query) => {
      const status = query.state.data?.status
      if (status === 'completed' || status === 'failed') return false
      return 3000
    },
  })

  const reset = () => {
    setJobId(null)
    mutation.reset()
  }

  return {
    start: mutation.mutate,
    isStarting: mutation.isPending,
    startError: mutation.error,
    jobId,
    job: poll.data ?? null,
    isPolling: poll.isFetching,
    reset,
  }
}

// ── Authenticated: start from repoId, poll, then invalidate repo detail ───────
export function useAuthAnalysis(repoId: string) {
  const queryClient = useQueryClient()
  const [jobId, setJobId] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: ({ owner, repo }: { owner: string; repo: string }) =>
      startAuthAnalysis(owner, repo, repoId),
    onSuccess: (job) => setJobId(job.jobId),
  })

  const poll = useQuery({
    queryKey: ['job', jobId],
    queryFn: () => pollJob(jobId!),
    enabled: !!jobId,
    refetchInterval: (query) => {
      const status = query.state.data?.status
      if (status === 'completed' || status === 'failed') return false
      return 3000
    },
  })

  // When job completes, refresh the repo detail so health score updates
  const jobStatus = poll.data?.status
  if (jobStatus === 'completed') {
    queryClient.invalidateQueries({ queryKey: ['repo', repoId] })
  }

  const reset = () => {
    setJobId(null)
    mutation.reset()
  }

  return {
    start: mutation.mutate,
    isStarting: mutation.isPending,
    jobId,
    job: poll.data ?? null,
    reset,
  }
}
