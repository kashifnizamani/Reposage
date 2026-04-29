import { Box, Typography, Grid } from '@mui/material'
import { motion } from 'framer-motion'
import type { AnalysisSummary } from '../../types'

interface StatCardProps {
  label: string
  value: number
  color: string
  delay?: number
}

function StatCard({ label, value, color, delay = 0 }: StatCardProps) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay }}>
      <Box sx={{
        bgcolor: 'background.paper',
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 2,
        p: 2,
        textAlign: 'center',
        position: 'relative',
        overflow: 'hidden',
        '&::after': {
          content: '""', position: 'absolute',
          bottom: 0, left: 0, right: 0, height: 2,
          background: color,
          borderRadius: '0 0 8px 8px',
        },
      }}>
        <Typography sx={{ fontFamily: '"Space Mono",monospace', fontSize: 28, fontWeight: 700, color, lineHeight: 1 }}>
          {value}
        </Typography>
        <Typography sx={{ fontSize: 11, color: 'text.disabled', letterSpacing: '.08em', textTransform: 'uppercase', mt: 0.5 }}>
          {label}
        </Typography>
      </Box>
    </motion.div>
  )
}

export default function AnalysisSummaryCards({ summary }: { summary: AnalysisSummary }) {
  return (
    <Box>
      <Typography sx={{ fontFamily: '"Space Mono",monospace', fontSize: 11, color: 'text.disabled', letterSpacing: '.1em', textTransform: 'uppercase', mb: 1.5 }}>
        By Severity
      </Typography>
      <Grid container spacing={1.5} sx={{ mb: 3 }}>
        {[
          { label: 'Critical', value: summary.bySeverity.critical, color: '#ff4455' },
          { label: 'High',     value: summary.bySeverity.high,     color: '#ff8c42' },
          { label: 'Medium',   value: summary.bySeverity.medium,   color: '#ffb340' },
          { label: 'Low',      value: summary.bySeverity.low,      color: '#7a9ab8' },
        ].map((item, i) => (
          <Grid item xs={3} key={item.label}>
            <StatCard {...item} delay={i * 0.05} />
          </Grid>
        ))}
      </Grid>

      <Typography sx={{ fontFamily: '"Space Mono",monospace', fontSize: 11, color: 'text.disabled', letterSpacing: '.1em', textTransform: 'uppercase', mb: 1.5 }}>
        By Category
      </Typography>
      <Grid container spacing={1.5}>
        {[
          { label: 'Security',     value: summary.byCategory.security,     color: '#ff4455' },
          { label: 'Secrets',      value: summary.byCategory.secrets,      color: '#a855f7' },
          { label: 'Code Quality', value: summary.byCategory.code_quality, color: '#00d4ff' },
          { label: 'Duplication',  value: summary.byCategory.duplication,  color: '#ffb340' },
        ].map((item, i) => (
          <Grid item xs={3} key={item.label}>
            <StatCard {...item} delay={0.2 + i * 0.05} />
          </Grid>
        ))}
      </Grid>
    </Box>
  )
}
