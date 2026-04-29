import { Box, Typography, Button, Grid, Chip, Alert, Skeleton } from '@mui/material'
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import PlayArrowIcon from '@mui/icons-material/PlayArrowRounded'
import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded'
import StarIcon from '@mui/icons-material/StarRounded'
import ForkIcon from '@mui/icons-material/CallSplitRounded'
import { getRepoDetail } from '../api'
import { useAuthAnalysis } from '../hooks/useAnalysisJob'
import HealthRing from '../components/common/HealthRing'
import JobStatusBar from '../components/analysis/JobStatusBar'
import AnalysisSummaryCards from '../components/analysis/AnalysisSummaryCards'
import IssuesTable from '../components/analysis/IssuesTable'

export default function RepoDetail() {
  const { repoId } = useParams<{ repoId: string }>()
  const navigate = useNavigate()

  const { data: repo, isLoading, error } = useQuery({
    queryKey: ['repo', repoId],
    queryFn: () => getRepoDetail(repoId!),
    enabled: !!repoId,
  })

  const { start, isStarting, job, reset } = useAuthAnalysis(repoId!)

  const handleAnalyze = () => {
    if (!repo) return
    const [owner, name] = repo.fullName.split('/')
    reset()
    start({ owner, repo: name })
  }

  const isRunning = job && job.status !== 'completed' && job.status !== 'failed'
  const result = job?.status === 'completed' ? job.result : null

  if (error) {
    return (
      <Box sx={{ p: 4 }}>
        <Alert severity="error">Failed to load repository. It may have been removed.</Alert>
      </Box>
    )
  }

  return (
    <Box sx={{ p: { xs: 3, md: 4 } }}>
      {/* Back */}
      <motion.div initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3 }}>
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate('/dashboard')}
          sx={{ color: 'text.secondary', mb: 3, '&:hover': { color: 'text.primary' } }}
        >
          Dashboard
        </Button>
      </motion.div>

      {/* Repo header */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <Box sx={{
          display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
          gap: 3, mb: 4, flexWrap: 'wrap',
        }}>
          <Box sx={{ display: 'flex', gap: 3, alignItems: 'flex-start', flex: 1, minWidth: 0 }}>
            {/* Health ring */}
            {isLoading
              ? <Skeleton variant="circular" width={140} height={140} sx={{ bgcolor: '#1e2d3d' }} />
              : <HealthRing score={repo?.healthScore ?? null} grade={undefined} size={140} />
            }

            {/* Info */}
            <Box sx={{ flex: 1, minWidth: 0, pt: 0.5 }}>
              {isLoading ? (
                <>
                  <Skeleton width={200} height={28} sx={{ bgcolor: '#1e2d3d', mb: 1 }} />
                  <Skeleton width={280} height={18} sx={{ bgcolor: '#1e2d3d' }} />
                </>
              ) : (
                <>
                  <Typography sx={{ fontFamily: '"Space Mono",monospace', fontSize: 22, fontWeight: 700, mb: 0.5 }}>
                    {repo?.name}
                  </Typography>
                  <Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 1.5 }}>
                    {repo?.fullName}
                  </Typography>

                  <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                    {repo?.language && (
                      <Chip label={repo.language} size="small" sx={{
                        bgcolor: 'rgba(0,212,255,0.08)', color: 'primary.main',
                        border: '1px solid rgba(0,212,255,0.2)',
                        fontFamily: '"Space Mono",monospace', fontSize: 10,
                      }} />
                    )}
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      <StarIcon sx={{ fontSize: 14, color: '#ffb340' }} />
                      <Typography sx={{ fontFamily: '"Space Mono",monospace', fontSize: 12, color: 'text.secondary' }}>
                        {repo?.stars?.toLocaleString()}
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      <ForkIcon sx={{ fontSize: 14, color: 'text.disabled' }} />
                      <Typography sx={{ fontFamily: '"Space Mono",monospace', fontSize: 12, color: 'text.secondary' }}>
                        {repo?.forks?.toLocaleString()}
                      </Typography>
                    </Box>
                    {repo?.lastAnalyzed && (
                      <Typography sx={{ fontSize: 12, color: 'text.disabled' }}>
                        Last analyzed: {new Date(repo.lastAnalyzed).toLocaleDateString()}
                      </Typography>
                    )}
                  </Box>
                </>
              )}
            </Box>
          </Box>

          {/* Run analysis button */}
          <Button
            variant="contained"
            startIcon={<PlayArrowIcon />}
            onClick={handleAnalyze}
            disabled={isLoading || isStarting || !!isRunning}
            sx={{ flexShrink: 0, px: 3, py: 1.4, fontSize: 14 }}
          >
            {isStarting || isRunning ? 'Running…' : 'Run Analysis'}
          </Button>
        </Box>
      </motion.div>

      {/* Job progress */}
      <JobStatusBar job={job} isStarting={isStarting} />

      {/* Analysis results */}
      {result && (
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          {/* Result summary banner */}
          <Box sx={{
            display: 'flex', alignItems: 'center', gap: 3, mb: 4,
            p: 2.5, bgcolor: 'background.paper',
            border: '1px solid', borderColor: 'divider', borderRadius: 2,
            flexWrap: 'wrap',
          }}>
            <Box sx={{ display: 'flex', gap: 3 }}>
              <Box sx={{ textAlign: 'center' }}>
                <Typography sx={{ fontFamily: '"Space Mono",monospace', fontSize: 32, fontWeight: 700, color: result.health.score >= 75 ? '#00ff88' : result.health.score >= 50 ? '#ffb340' : '#ff4455', lineHeight: 1 }}>
                  {result.health.score}
                </Typography>
                <Typography sx={{ fontSize: 11, color: 'text.disabled', letterSpacing: '.08em', textTransform: 'uppercase' }}>Health Score</Typography>
              </Box>
              <Box sx={{ textAlign: 'center' }}>
                <Typography sx={{ fontFamily: '"Space Mono",monospace', fontSize: 32, fontWeight: 700, lineHeight: 1 }}>
                  {result.health.grade}
                </Typography>
                <Typography sx={{ fontSize: 11, color: 'text.disabled', letterSpacing: '.08em', textTransform: 'uppercase' }}>Grade</Typography>
              </Box>
            </Box>
            <Box sx={{ flex: 1, borderLeft: '1px solid', borderColor: 'divider', pl: 3 }}>
              <Typography sx={{ fontFamily: '"Space Mono",monospace', fontSize: 20, fontWeight: 700 }}>
                {result.summary.totalIssues}
                <Typography component="span" sx={{ fontFamily: '"DM Sans",sans-serif', fontSize: 13, color: 'text.secondary', ml: 1 }}>
                  total issues found
                </Typography>
              </Typography>
              <Typography sx={{ fontSize: 13, color: 'text.disabled', mt: 0.3 }}>
                Analyzed {new Date(result.analyzedAt).toLocaleString()} · Results saved to database
              </Typography>
            </Box>
          </Box>

          {/* Breakdown */}
          <Box sx={{ mb: 4 }}>
            <AnalysisSummaryCards summary={result.summary} />
          </Box>

          {/* Issues */}
          <Box sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: 2, p: 2.5 }}>
            <Typography sx={{ fontFamily: '"Space Mono",monospace', fontSize: 13, fontWeight: 700, mb: 2 }}>
              Issues
              <Typography component="span" sx={{ fontFamily: '"DM Sans",sans-serif', fontSize: 12, color: 'text.secondary', ml: 1 }}>
                (top {result.issues.length} by severity)
              </Typography>
            </Typography>
            <IssuesTable issues={result.issues} />
          </Box>
        </motion.div>
      )}

      {/* Empty state — no analysis run yet */}
      {!result && !isRunning && !isStarting && !job && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}>
          <Box sx={{
            textAlign: 'center', py: 10,
            bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider',
            borderRadius: 2,
          }}>
            <Typography sx={{ fontFamily: '"Space Mono",monospace', fontSize: 14, color: 'text.secondary', mb: 1 }}>
              No analysis results yet
            </Typography>
            <Typography sx={{ fontSize: 13, color: 'text.disabled', mb: 3 }}>
              Click "Run Analysis" to scan this repository with ESLint, Semgrep, Gitleaks, and JSCPD
            </Typography>
            <Button variant="outlined" startIcon={<PlayArrowIcon />} onClick={handleAnalyze}>
              Run Analysis
            </Button>
          </Box>
        </motion.div>
      )}
    </Box>
  )
}
