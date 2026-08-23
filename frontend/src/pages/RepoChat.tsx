import { useState, useRef, useEffect } from 'react'
import { Box, Typography, TextField, IconButton, Paper, Chip, CircularProgress } from '@mui/material'
import SendIcon from '@mui/icons-material/Send'
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome'
import PersonIcon from '@mui/icons-material/Person'
import { useOutletContext } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { sendChatMessage } from '../api'
import type { RepoDetail, AnalysisJob } from '../types'

interface OutletContext {
  repo: RepoDetail | undefined
  job: AnalysisJob | null
  isStarting: boolean
  handleAnalyze: () => void
}

interface Message {
  role: 'user' | 'model'
  content: string
  sources?: any[]
}

export default function RepoChat() {
  const { repo } = useOutletContext<OutletContext>()
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const hasEmbeddings = !!repo?.latestReport?.aiStatus && repo.latestReport.aiStatus === 'ready'

  const handleSend = async () => {
    if (!input.trim() || !repo || loading) return

    const userMessage: Message = { role: 'user', content: input.trim() }
    setMessages((prev) => [...prev, userMessage])
    setInput('')
    setLoading(true)

    try {
      const history = messages.map((m) => ({ role: m.role, content: m.content }))
      const response = await sendChatMessage(
        repo.id,
        userMessage.content,
        history,
        repo.fullName,
      )
      setMessages((prev) => [
        ...prev,
        { role: 'model', content: response.reply, sources: response.sources },
      ])
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'model', content: 'Something went wrong. Please try again.' },
      ])
    } finally {
      setLoading(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  // No analysis or summary yet
  if (!hasEmbeddings) {
    return (
      <Box sx={{
        textAlign: 'center', py: 10,
        bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: 2,
      }}>
        <AutoAwesomeIcon sx={{ fontSize: 32, color: 'primary.main', mb: 2 }} />
        <Typography sx={{ fontFamily: '"Space Mono",monospace', fontSize: 14, color: 'text.secondary', mb: 1 }}>
          Chat not available yet
        </Typography>
        <Typography sx={{ fontSize: 13, color: 'text.disabled' }}>
          Run an analysis and generate an AI summary first to enable the chatbot
        </Typography>
      </Box>
    )
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '70vh' }}>
      {/* Messages */}
      <Box sx={{
        flex: 1, overflowY: 'auto', mb: 2,
        display: 'flex', flexDirection: 'column', gap: 2,
        pr: 1,
      }}>
        {messages.length === 0 && (
          <Box sx={{ textAlign: 'center', py: 6 }}>
            <AutoAwesomeIcon sx={{ fontSize: 28, color: 'primary.main', mb: 1.5 }} />
            <Typography sx={{ fontFamily: '"Space Mono",monospace', fontSize: 13, color: 'text.secondary', mb: 1 }}>
              Ask anything about this repository
            </Typography>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', justifyContent: 'center', mt: 2 }}>
              {[
                'Which file has the most issues?',
                'What are the critical security problems?',
                'What should I fix first?',
                'Are there any hardcoded secrets?',
              ].map((suggestion) => (
                <Chip
                  key={suggestion}
                  label={suggestion}
                  size="small"
                  onClick={() => setInput(suggestion)}
                  sx={{
                    fontSize: 11, cursor: 'pointer',
                    bgcolor: 'rgba(0,212,255,0.06)',
                    color: 'text.secondary',
                    border: '1px solid rgba(0,212,255,0.15)',
                    '&:hover': { bgcolor: 'rgba(0,212,255,0.12)' },
                  }}
                />
              ))}
            </Box>
          </Box>
        )}

        <AnimatePresence initial={false}>
          {messages.map((msg, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
            >
              <Box sx={{
                display: 'flex',
                gap: 1.5,
                alignItems: 'flex-start',
                flexDirection: msg.role === 'user' ? 'row-reverse' : 'row',
              }}>
                {/* Avatar */}
                <Box sx={{
                  width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  bgcolor: msg.role === 'user' ? 'rgba(0,212,255,0.15)' : 'rgba(0,255,136,0.1)',
                }}>
                  {msg.role === 'user'
                    ? <PersonIcon sx={{ fontSize: 14, color: 'primary.main' }} />
                    : <AutoAwesomeIcon sx={{ fontSize: 14, color: '#00ff88' }} />
                  }
                </Box>

                {/* Bubble */}
                <Paper sx={{
                  p: 1.5, maxWidth: '75%',
                  bgcolor: msg.role === 'user' ? 'rgba(0,212,255,0.08)' : 'background.paper',
                  border: '1px solid',
                  borderColor: msg.role === 'user' ? 'rgba(0,212,255,0.2)' : 'divider',
                  borderRadius: 2,
                }}>
                  <Typography sx={{ fontSize: 13, color: 'text.primary', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>
                    {msg.content}
                  </Typography>
                </Paper>
              </Box>
            </motion.div>
          ))}
        </AnimatePresence>

        {/* Typing indicator */}
        {loading && (
          <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
            <Box sx={{
              width: 28, height: 28, borderRadius: '50%',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              bgcolor: 'rgba(0,255,136,0.1)',
            }}>
              <AutoAwesomeIcon sx={{ fontSize: 14, color: '#00ff88' }} />
            </Box>
            <CircularProgress size={16} sx={{ color: 'primary.main' }} />
          </Box>
        )}

        <div ref={bottomRef} />
      </Box>

      {/* Input */}
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-end' }}>
        <TextField
          fullWidth
          multiline
          maxRows={4}
          placeholder="Ask about this repository…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={loading}
          sx={{
            '& .MuiOutlinedInput-root': {
              fontSize: 13,
              '& fieldset': { borderColor: 'divider' },
              '&:hover fieldset': { borderColor: 'primary.main' },
            },
          }}
        />
        <IconButton
          onClick={handleSend}
          disabled={!input.trim() || loading}
          sx={{
            bgcolor: 'primary.main', color: '#000',
            width: 44, height: 44, flexShrink: 0,
            '&:hover': { bgcolor: 'primary.dark' },
            '&:disabled': { bgcolor: 'action.disabledBackground' },
          }}
        >
          <SendIcon sx={{ fontSize: 18 }} />
        </IconButton>
      </Box>
    </Box>
  )
}