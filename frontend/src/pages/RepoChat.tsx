import { useState, useRef, useEffect } from "react";
import {
  Box,
  Typography,
  TextField,
  IconButton,
  Paper,
  Chip,
  CircularProgress,
  Button,
  Divider,
} from "@mui/material";
import SendIcon from "@mui/icons-material/Send";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import PersonIcon from "@mui/icons-material/Person";
import AddIcon from "@mui/icons-material/Add";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import RefreshIcon from "@mui/icons-material/Refresh";
import { useOutletContext } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { sendChatMessage, getChatSessions, getSessionMessages } from "../api";
import { describeApiError, type ApiErrorInfo } from "../api/errors";
import type { RepoDetail, AnalysisJob } from "../types";

interface OutletContext {
  repo: RepoDetail | undefined;
  job: AnalysisJob | null;
  isStarting: boolean;
  handleAnalyze: () => void;
}

interface Message {
  role: "user" | "model";
  content: string;
  sources?: any[];
  /** Set when the question could not be answered. */
  error?: ApiErrorInfo;
  /** The question to send again when the user clicks "Try again". */
  retryText?: string;
  /** When the error happened (for the retry countdown). */
  failedAt?: number;
}

/**
 * "Try again" button. When the backend says how long to wait (rate limit),
 * it counts down first so the user doesn't hit the limit again immediately.
 */
function RetryButton({
  error,
  failedAt,
  disabled,
  onRetry,
}: {
  error: ApiErrorInfo;
  failedAt: number;
  disabled: boolean;
  onRetry: () => void;
}) {
  const waitUntil = failedAt + (error.retryAfterSeconds ?? 0) * 1000;
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (Date.now() >= waitUntil) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waitUntil]);

  const secondsLeft = Math.max(0, Math.ceil((waitUntil - now) / 1000));

  return (
    <Button
      size="small"
      variant="outlined"
      color="error"
      startIcon={<RefreshIcon sx={{ fontSize: 14 }} />}
      disabled={disabled || secondsLeft > 0}
      onClick={onRetry}
      sx={{ mt: 1, fontSize: 11, py: 0.25 }}
    >
      {secondsLeft > 0 ? `Try again in ${secondsLeft}s` : "Try again"}
    </Button>
  );
}

export default function RepoChat() {
  const { repo } = useOutletContext<OutletContext>();
  const queryClient = useQueryClient();

  const [activeSessionId, setActiveSessionId] = useState<string | undefined>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const hasEmbeddings = repo?.latestReport?.embeddingStatus === "ready";

  // Fetch existing sessions
  const { data: sessions = [] } = useQuery({
    queryKey: ["chat-sessions", repo?.id],
    queryFn: () => getChatSessions(repo!.id),
    enabled: !!repo?.id && hasEmbeddings,
  });

  // Load messages when session changes
  useEffect(() => {
    if (!activeSessionId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    getSessionMessages(activeSessionId)
      .then((msgs) => {
        if (cancelled) return;
        setMessages(
          msgs.map((m: any) => ({
            role: m.role,
            content: m.content,
            sources: m.sources,
          })),
        );
      })
      .catch(() => {
        if (!cancelled)
          setMessages([
            {
              role: "model",
              content: "Could not load this conversation. Please try again.",
            },
          ]);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSessionId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleNewSession = () => {
    setActiveSessionId(undefined);
    setMessages([]);
  };

  const handleSelectSession = (sessionId: string) => {
    setActiveSessionId(sessionId);
  };

  const handleSend = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || !repo || loading) return;

    const userMessage: Message = { role: "user", content: text };
    setMessages((prev) => [...prev, userMessage]);
    if (textOverride === undefined) setInput("");
    setLoading(true);

    try {
      const response = await sendChatMessage(
        repo.id,
        userMessage.content,
        repo.fullName,
        activeSessionId,
      );

      // If new session was created, set it as active and refresh sessions list
      if (!activeSessionId) {
        setActiveSessionId(response.sessionId);
        queryClient.invalidateQueries({ queryKey: ["chat-sessions", repo.id] });
      }

      setMessages((prev) => [
        ...prev,
        { role: "model", content: response.reply, sources: response.sources },
      ]);
    } catch (err) {
      // Show what actually went wrong (e.g. AI rate limit) and offer a retry.
      // The backend does not keep the unanswered question, so retrying is safe.
      const error = describeApiError(
        err,
        "The assistant could not answer right now. Please try again.",
      );
      setMessages((prev) => [
        ...prev,
        {
          role: "model",
          content: error.message,
          error,
          retryText: text,
          failedAt: Date.now(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  /** Removes the failed question + error bubble, then asks again. */
  const handleRetry = (errorIndex: number) => {
    const failed = messages[errorIndex];
    if (!failed?.retryText) return;
    setMessages((prev) =>
      prev.filter(
        (_, i) =>
          i !== errorIndex &&
          !(i === errorIndex - 1 && prev[i].role === "user"),
      ),
    );
    handleSend(failed.retryText);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (!hasEmbeddings) {
    return (
      <Box
        sx={{
          textAlign: "center",
          py: 10,
          bgcolor: "background.paper",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 2,
        }}
      >
        <AutoAwesomeIcon sx={{ fontSize: 32, color: "primary.main", mb: 2 }} />
        <Typography
          sx={{
            fontFamily: '"Space Mono",monospace',
            fontSize: 14,
            color: "text.secondary",
            mb: 1,
          }}
        >
          Chat not available yet
        </Typography>
        <Typography sx={{ fontSize: 13, color: "text.disabled" }}>
          Run an analysis and generate an AI summary first to enable the chatbot
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ display: "flex", gap: 2, height: "72vh" }}>
      {/* Sessions sidebar */}
      <Box
        sx={{
          width: 220,
          flexShrink: 0,
          bgcolor: "background.paper",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 2,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <Box sx={{ p: 1.5, borderBottom: "1px solid", borderColor: "divider" }}>
          <Button
            fullWidth
            size="small"
            startIcon={<AddIcon />}
            onClick={handleNewSession}
            sx={{
              fontFamily: '"Space Mono",monospace',
              fontSize: 11,
              textTransform: "none",
            }}
          >
            New Chat
          </Button>
        </Box>

        <Box sx={{ flex: 1, overflowY: "auto", p: 1 }}>
          {sessions.length === 0 && (
            <Typography
              sx={{
                fontSize: 11,
                color: "text.disabled",
                textAlign: "center",
                mt: 2,
              }}
            >
              No sessions yet
            </Typography>
          )}
          {sessions.map((session: any) => {
            const preview = session.messages?.[0]?.content ?? "Empty session";
            const isActive = session.id === activeSessionId;
            return (
              <Box
                key={session.id}
                onClick={() => handleSelectSession(session.id)}
                sx={{
                  p: 1.5,
                  mb: 0.5,
                  borderRadius: 1,
                  cursor: "pointer",
                  bgcolor: isActive ? "rgba(0,212,255,0.08)" : "transparent",
                  border: "1px solid",
                  borderColor: isActive ? "rgba(0,212,255,0.2)" : "transparent",
                  "&:hover": { bgcolor: "rgba(255,255,255,0.04)" },
                }}
              >
                <Typography
                  sx={{
                    fontSize: 11,
                    color: isActive ? "primary.main" : "text.secondary",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                  }}
                >
                  {preview}
                </Typography>
                <Typography
                  sx={{ fontSize: 10, color: "text.disabled", mt: 0.5 }}
                >
                  {new Date(session.updatedAt).toLocaleDateString()}
                </Typography>
              </Box>
            );
          })}
        </Box>
      </Box>

      {/* Chat area */}
      <Box sx={{ flex: 1, display: "flex", flexDirection: "column" }}>
        {/* Messages */}
        <Box
          sx={{
            flex: 1,
            overflowY: "auto",
            mb: 2,
            display: "flex",
            flexDirection: "column",
            gap: 2,
            pr: 1,
          }}
        >
          {messages.length === 0 && (
            <Box sx={{ textAlign: "center", py: 6 }}>
              <AutoAwesomeIcon
                sx={{ fontSize: 28, color: "primary.main", mb: 1.5 }}
              />
              <Typography
                sx={{
                  fontFamily: '"Space Mono",monospace',
                  fontSize: 13,
                  color: "text.secondary",
                  mb: 1,
                }}
              >
                Ask anything about this repository
              </Typography>
              <Box
                sx={{
                  display: "flex",
                  gap: 1,
                  flexWrap: "wrap",
                  justifyContent: "center",
                  mt: 2,
                }}
              >
                {[
                  "Which file has the most issues?",
                  "What are the critical security problems?",
                  "What should I fix first?",
                  "Are there any hardcoded secrets?",
                ].map((suggestion) => (
                  <Chip
                    key={suggestion}
                    label={suggestion}
                    size="small"
                    onClick={() => setInput(suggestion)}
                    sx={{
                      fontSize: 11,
                      cursor: "pointer",
                      bgcolor: "rgba(0,212,255,0.06)",
                      color: "text.secondary",
                      border: "1px solid rgba(0,212,255,0.15)",
                      "&:hover": { bgcolor: "rgba(0,212,255,0.12)" },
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
                <Box
                  sx={{
                    display: "flex",
                    gap: 1.5,
                    alignItems: "flex-start",
                    flexDirection: msg.role === "user" ? "row-reverse" : "row",
                  }}
                >
                  <Box
                    sx={{
                      width: 28,
                      height: 28,
                      borderRadius: "50%",
                      flexShrink: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      bgcolor:
                        msg.role === "user"
                          ? "rgba(0,212,255,0.15)"
                          : "rgba(0,255,136,0.1)",
                    }}
                  >
                    {msg.role === "user" ? (
                      <PersonIcon
                        sx={{ fontSize: 14, color: "primary.main" }}
                      />
                    ) : msg.error ? (
                      <ErrorOutlineIcon
                        sx={{ fontSize: 14, color: "error.main" }}
                      />
                    ) : (
                      <AutoAwesomeIcon
                        sx={{ fontSize: 14, color: "#00ff88" }}
                      />
                    )}
                  </Box>
                  <Paper
                    sx={{
                      p: 1.5,
                      maxWidth: "75%",
                      bgcolor:
                        msg.role === "user"
                          ? "rgba(0,212,255,0.08)"
                          : msg.error
                            ? "rgba(255,82,82,0.08)"
                            : "background.paper",
                      border: "1px solid",
                      borderColor:
                        msg.role === "user"
                          ? "rgba(0,212,255,0.2)"
                          : msg.error
                            ? "rgba(255,82,82,0.4)"
                            : "divider",
                      borderRadius: 2,
                    }}
                  >
                    <Typography
                      sx={{
                        fontSize: 13,
                        color: "text.primary",
                        lineHeight: 1.7,
                        whiteSpace: "pre-wrap",
                      }}
                    >
                      {msg.content}
                    </Typography>
                    {msg.sources?.length ? (
                      <Box sx={{ mt: 1 }}>
                        {msg.sources.map((source, index) => (
                          <Button
                            key={index}
                            size="small"
                            href={source.metadata?.sourceUrl || undefined}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Source {index + 1}:{" "}
                            {source.metadata?.filePath || source.chunkType}
                          </Button>
                        ))}
                      </Box>
                    ) : null}
                    {msg.error && msg.retryText && (
                      <RetryButton
                        error={msg.error}
                        failedAt={msg.failedAt ?? 0}
                        disabled={loading}
                        onRetry={() => handleRetry(i)}
                      />
                    )}
                  </Paper>
                </Box>
              </motion.div>
            ))}
          </AnimatePresence>

          {loading && (
            <Box sx={{ display: "flex", gap: 1.5, alignItems: "center" }}>
              <Box
                sx={{
                  width: 28,
                  height: 28,
                  borderRadius: "50%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  bgcolor: "rgba(0,255,136,0.1)",
                }}
              >
                <AutoAwesomeIcon sx={{ fontSize: 14, color: "#00ff88" }} />
              </Box>
              <CircularProgress size={16} sx={{ color: "primary.main" }} />
            </Box>
          )}

          <div ref={bottomRef} />
        </Box>

        {/* Input */}
        <Box sx={{ display: "flex", gap: 1, alignItems: "flex-end" }}>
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
              "& .MuiOutlinedInput-root": {
                fontSize: 13,
                "& fieldset": { borderColor: "divider" },
                "&:hover fieldset": { borderColor: "primary.main" },
              },
            }}
          />
          <IconButton
            onClick={() => handleSend()}
            disabled={!input.trim() || loading}
            sx={{
              bgcolor: "primary.main",
              color: "#000",
              width: 44,
              height: 44,
              flexShrink: 0,
              "&:hover": { bgcolor: "primary.dark" },
              "&:disabled": { bgcolor: "action.disabledBackground" },
            }}
          >
            <SendIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </Box>
      </Box>
    </Box>
  );
}
