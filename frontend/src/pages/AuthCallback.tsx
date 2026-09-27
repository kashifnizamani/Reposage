import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Box, CircularProgress, Typography, Alert, Button } from '@mui/material'
import { motion } from 'framer-motion'
import { useAuth } from '../context/AuthContext'
import api from '../api/axios'
import type { User } from '../types'

/** Reads the user id / username from the JWT payload (no verification needed client-side). */
function decodeJwt(token: string): { sub: string; username: string } {
  const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
  return JSON.parse(atob(base64))
}

export default function AuthCallback() {
  const [params] = useSearchParams()
  const { login } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)

  // React StrictMode runs effects twice in dev; the login code is single-use,
  // so make sure we only exchange it once.
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true

    const code = params.get('code')
    const legacyToken = params.get('token') // old backend versions sent the JWT directly

    if (!code && !legacyToken) {
      setError('No login code received from GitHub. Please try again.')
      return
    }

    const getToken = async (): Promise<string> => {
      if (code) {
        const res = await api.post<{ token: string }>('/auth/exchange', { code })
        return res.data.token
      }
      return legacyToken as string
    }

    ;(async () => {
      let token: string
      try {
        token = await getToken()
      } catch {
        setError('Your login link expired or was already used. Please log in again.')
        return
      }

      // Store token first so the axios interceptor can use it
      localStorage.setItem('reposage_token', token)

      try {
        const res = await api.get<User>('/users/me')
        login(token, res.data)
      } catch {
        // If fetching the user fails, still log in with minimal data from the token
        try {
          const payload = decodeJwt(token)
          const minimalUser: User = {
            id: payload.sub,
            username: payload.username,
            githubId: '',
            avatarUrl: null,
          }
          login(token, minimalUser)
        } catch {
          localStorage.removeItem('reposage_token')
          setError('Authentication failed. Please try again.')
          return
        }
      }

      // replace: removes the ?code=… URL from browser history
      navigate('/dashboard', { replace: true })
    })()
  }, [])

  if (error) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', bgcolor: 'background.default', p: 3, gap: 2 }}>
        <Alert severity="error" sx={{ maxWidth: 400 }}>
          {error}
        </Alert>
        <Button variant="outlined" onClick={() => navigate('/', { replace: true })}>
          Back to home
        </Button>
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
