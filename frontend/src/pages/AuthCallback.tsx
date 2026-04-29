import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Box, CircularProgress, Typography, Alert } from '@mui/material'
import { motion } from 'framer-motion'
import { useAuth } from '../context/AuthContext'
import api from '../api/axios'
import type { User } from '../types'

export default function AuthCallback() {
  const [params] = useSearchParams()
  const { login } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const token = params.get('token')

    if (!token) {
      setError('No token received from GitHub. Please try again.')
      return
    }

    // Store token first so the axios interceptor can use it
    localStorage.setItem('reposage_token', token)

    // Fetch the current user using the token
    api.get<User[]>('/users')
      .then((res) => {
        // Decode JWT payload to get user id
        const payload = JSON.parse(atob(token.split('.')[1]))
        const userId = payload.sub

        // Find the user in the list or fetch directly
        return api.get<User>(`/users/${userId}`)
      })
      .then((res) => {
        login(token, res.data)
        navigate('/dashboard', { replace: true })
      })
      .catch(() => {
        // If fetching user fails, still log in with minimal data from token
        try {
          const payload = JSON.parse(atob(token.split('.')[1]))
          const minimalUser: User = {
            id: payload.sub,
            username: payload.username,
            githubId: '',
            avatarUrl: null,
          }
          login(token, minimalUser)
          navigate('/dashboard', { replace: true })
        } catch {
          setError('Authentication failed. Please try again.')
        }
      })
  }, [])

  if (error) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', bgcolor: 'background.default', p: 3 }}>
        <Alert severity="error" sx={{ maxWidth: 400 }}>
          {error}
        </Alert>
      </Box>
    )
  }

  return (
    <Box sx={{
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      minHeight: '100vh', bgcolor: 'background.default',
      gap: 2,
    }}>
      <motion.div animate={{ scale: [1, 1.05, 1] }} transition={{ duration: 1.5, repeat: Infinity }}>
        <Box sx={{
          width: 56, height: 56,
          background: 'linear-gradient(135deg, #00d4ff, #a855f7)',
          borderRadius: '14px',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontFamily: '"Space Mono",monospace', fontSize: 18, fontWeight: 700, color: '#000',
        }}>RS</Box>
      </motion.div>
      <CircularProgress size={24} sx={{ color: 'primary.main' }} />
      <Typography sx={{ fontFamily: '"Space Mono",monospace', fontSize: 13, color: 'text.secondary' }}>
        Authenticating…
      </Typography>
    </Box>
  )
}
