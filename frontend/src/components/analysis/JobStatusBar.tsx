import { Box, Typography, LinearProgress } from '@mui/material'
import { motion, AnimatePresence } from 'framer-motion'
import type { AnalysisJob } from '../../types'

const STEP_ORDER = ['pending', 'cloning', 'running', 'completed', 'failed']

function stepProgress(status: string): number {
  const map: Record<string, number> = { pending: 5, cloning: 25, running: 70, completed: 100, failed: 100 }
  return map[status] ?? 0
}

interface Props { job: AnalysisJob | null; isStarting: boolean }

export default function JobStatusBar({ job, isStarting }: Props) {
  if (!isStarting && !job) return null

  const status = job?.status ?? 'pending'
  const isFailed = status === 'failed'
  const isDone = status === 'completed'
  const progress = stepProgress(status)

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.3 }}
      >
        <Box sx={{
          border: '1px solid',
          borderColor: isFailed ? 'error.main' : isDone ? 'success.main' : 'primary.main',
          borderRadius: 2,
          p: 2.5,
          bgcolor: 'background.paper',
          mb: 3,
          position: 'relative',
          overflow: 'hidden',
        }}>
          {/* glow top */}
          <Box sx={{
            position: 'absolute', top: 0, left: 0, right: 0, height: 1,
            background: isFailed
              ? 'linear-gradient(90deg, transparent, #ff4455, transparent)'
              : isDone
              ? 'linear-gradient(90deg, transparent, #00ff88, transparent)'
              : 'linear-gradient(90deg, transparent, #00d4ff, transparent)',
          }} />

          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
            <Typography sx={{ fontFamily: '"Space Mono",monospace', fontSize: 12, color: isFailed ? 'error.main' : isDone ? 'success.main' : 'primary.main' }}>
              {isStarting && !job ? 'Initializing…' : job?.step}
            </Typography>
            <Typography sx={{ fontFamily: '"Space Mono",monospace', fontSize: 11, color: 'text.disabled' }}>
              {progress}%
            </Typography>
          </Box>

          <LinearProgress
            variant="determinate"
            value={progress}
            sx={{
              height: 4,
              '& .MuiLinearProgress-bar': {
                background: isFailed
                  ? '#ff4455'
                  : isDone
                  ? 'linear-gradient(90deg,#00ff88,#00d4ff)'
                  : 'linear-gradient(90deg,#00d4ff,#a855f7)',
                transition: 'transform 0.8s ease',
              },
            }}
          />

          {isFailed && job?.error && (
            <Typography sx={{ mt: 1, fontSize: 12, color: 'error.main' }}>
              Error: {job.error}
            </Typography>
          )}
        </Box>
      </motion.div>
    </AnimatePresence>
  )
}
