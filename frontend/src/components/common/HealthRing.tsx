import { Box, Typography } from '@mui/material'
import { motion } from 'framer-motion'

interface Props {
  score: number | null
  grade?: string
  size?: number
}

function gradeColor(score: number | null): string {
  if (score === null) return '#3d5570'
  if (score >= 75) return '#00ff88'
  if (score >= 50) return '#ffb340'
  return '#ff4455'
}

export default function HealthRing({ score, grade, size = 160 }: Props) {
  const r = (size / 2) - 12
  const circ = 2 * Math.PI * r
  const pct = score === null ? 0 : Math.min(Math.max(score, 0), 100)
  const offset = circ - (pct / 100) * circ
  const color = gradeColor(score)

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
      <Box sx={{ position: 'relative', width: size, height: size }}>
        <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
          {/* track */}
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#161e28" strokeWidth={10} />
          {/* fill */}
          <motion.circle
            cx={size / 2} cy={size / 2} r={r}
            fill="none"
            stroke={color}
            strokeWidth={10}
            strokeLinecap="round"
            strokeDasharray={circ}
            initial={{ strokeDashoffset: circ }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 1.2, ease: [0.4, 0, 0.2, 1] }}
          />
        </svg>
        {/* center text */}
        <Box sx={{
          position: 'absolute', inset: 0,
          display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
        }}>
          <Typography sx={{
            fontFamily: '"Space Mono",monospace',
            fontSize: size > 120 ? 36 : 24,
            fontWeight: 700,
            color,
            lineHeight: 1,
          }}>
            {score === null ? '—' : score}
          </Typography>
          {size > 120 && (
            <Typography sx={{ fontSize: 11, color: 'text.disabled', letterSpacing: '.1em', textTransform: 'uppercase', mt: 0.5 }}>
              score index
            </Typography>
          )}
        </Box>
      </Box>
      {grade && score !== null && (
        <Box sx={{
          display: 'inline-flex', alignItems: 'center', gap: 0.7,
          bgcolor: `${color}18`, border: `1px solid ${color}44`,
          borderRadius: '20px', px: 1.5, py: 0.4,
          fontFamily: '"Space Mono",monospace', fontSize: 12,
          color,
        }}>
          <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: color, animation: score >= 75 ? 'pulse 2s infinite' : 'none' }} />
          Grade {grade}
        </Box>
      )}
    </Box>
  )
}
