import { Box, Typography, Grid, TextField, InputAdornment, CircularProgress, Alert } from '@mui/material'
import SearchIcon from '@mui/icons-material/SearchRounded'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { motion } from 'framer-motion'
import { useAuth } from '../context/AuthContext'
import { getUserRepos, getRepoDetail } from '../api'
import RepoCard from '../components/repos/RepoCard'
import type { RepoDetail } from '../types'

export default function Dashboard() {
  const { user } = useAuth()
  const [search, setSearch] = useState('')

  // Fetch repo list
  const { data: repos, isLoading, error } = useQuery({
    queryKey: ['repos', user?.id],
    queryFn: () => getUserRepos(user!.id),
    enabled: !!user?.id,
    staleTime: 60_000,
  })

  // Fetch detail (includes healthScore) for each repo
  const detailQueries = useQuery({
    queryKey: ['repoDetails', repos?.map((r) => r.id)],
    queryFn: async (): Promise<RepoDetail[]> => {
      if (!repos) return []
      const details = await Promise.allSettled(
        repos.map((r) => getRepoDetail(r.id)),
      )
      return details
        .filter((d): d is PromiseFulfilledResult<RepoDetail> => d.status === 'fulfilled')
        .map((d) => d.value)
    },
    enabled: !!repos && repos.length > 0,
    staleTime: 30_000,
  })

  const repoDetails = detailQueries.data ?? []

  const filtered = repoDetails.filter((r) =>
    r.name.toLowerCase().includes(search.toLowerCase()) ||
    r.language?.toLowerCase().includes(search.toLowerCase()),
  )

  // Stats
  const analyzed = repoDetails.filter((r) => r.healthScore !== null).length
  const avgScore = analyzed > 0
    ? Math.round(repoDetails.filter((r) => r.healthScore !== null).reduce((s, r) => s + r.healthScore!, 0) / analyzed)
    : null

  return (
    <Box sx={{ p: { xs: 3, md: 4 } }}>
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <Box sx={{ mb: 4 }}>
          <Typography variant="h4" sx={{ fontSize: 26, mb: 0.5 }}>
            Dashboard
          </Typography>
          <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
            Welcome back, {user?.username} — {repoDetails.length} repositories synced
          </Typography>
        </Box>
      </motion.div>

      {/* Quick stats */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.1 }}>
        <Grid container spacing={2} sx={{ mb: 4 }}>
          {[
            { label: 'Total Repos', value: repoDetails.length, color: '#00d4ff' },
            { label: 'Analyzed', value: analyzed, color: '#00ff88' },
            { label: 'Avg Health Score', value: avgScore !== null ? `${avgScore}` : '—', color: avgScore !== null ? (avgScore >= 75 ? '#00ff88' : avgScore >= 50 ? '#ffb340' : '#ff4455') : '#3d5570' },
            { label: 'Pending Analysis', value: repoDetails.length - analyzed, color: '#ffb340' },
          ].map((stat, i) => (
            <Grid item xs={6} md={3} key={stat.label}>
              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.1 + i * 0.06 }}>
                <Box sx={{
                  bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider',
                  borderRadius: 2, p: 2.5,
                  position: 'relative', overflow: 'hidden',
                  '&::after': { content: '""', position: 'absolute', bottom: 0, left: 0, right: 0, height: 2, background: stat.color, borderRadius: '0 0 8px 8px' },
                }}>
                  <Typography sx={{ fontFamily: '"Space Mono",monospace', fontSize: 28, fontWeight: 700, color: stat.color, lineHeight: 1 }}>
                    {stat.value}
                  </Typography>
                  <Typography sx={{ fontSize: 12, color: 'text.disabled', letterSpacing: '.08em', textTransform: 'uppercase', mt: 0.5 }}>
                    {stat.label}
                  </Typography>
                </Box>
              </motion.div>
            </Grid>
          ))}
        </Grid>
      </motion.div>

      {/* Search */}
      <Box sx={{ mb: 3 }}>
        <TextField
          placeholder="Search repositories or language…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          size="small"
          sx={{ width: { xs: '100%', md: 360 } }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon sx={{ color: 'text.disabled', fontSize: 17 }} />
              </InputAdornment>
            ),
          }}
        />
      </Box>

      {/* States */}
      {isLoading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress size={32} sx={{ color: 'primary.main' }} />
        </Box>
      )}

      {error && (
        <Alert severity="error">Failed to load repositories. Make sure you're logged in.</Alert>
      )}

      {/* Grid */}
      {!isLoading && repoDetails.length === 0 && !error && (
        <Box sx={{
          textAlign: 'center', py: 10,
          bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: 2,
        }}>
          <Typography sx={{ fontFamily: '"Space Mono",monospace', fontSize: 14, color: 'text.secondary' }}>
            No repositories found
          </Typography>
          <Typography sx={{ fontSize: 13, color: 'text.disabled', mt: 0.5 }}>
            Make sure your GitHub account has public repositories
          </Typography>
        </Box>
      )}

      <Grid container spacing={2}>
        {filtered.map((repo, i) => (
          <Grid item xs={12} sm={6} md={4} key={repo.id}>
            <RepoCard repo={repo} index={i} />
          </Grid>
        ))}
      </Grid>
    </Box>
  )
}
