import { Chip } from '@mui/material'
import type { IssueSeverity } from '../../types'

const CONFIG: Record<IssueSeverity, { color: string; bg: string }> = {
  critical: { color: '#ff4455', bg: 'rgba(255,68,85,0.12)' },
  high:     { color: '#ff8c42', bg: 'rgba(255,140,66,0.12)' },
  medium:   { color: '#ffb340', bg: 'rgba(255,179,64,0.12)' },
  low:      { color: '#7a9ab8', bg: 'rgba(122,154,184,0.12)' },
}

export default function SeverityChip({ severity }: { severity: IssueSeverity }) {
  const c = CONFIG[severity]
  return (
    <Chip
      label={severity}
      size="small"
      sx={{
        bgcolor: c.bg,
        color: c.color,
        border: `1px solid ${c.color}44`,
        fontFamily: '"Space Mono",monospace',
        fontSize: 10,
        height: 20,
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '.05em',
      }}
    />
  )
}
