import { useState, useEffect } from "react";
import {
  Box,
  Typography,
  TextField,
  Button,
  Alert,
  CircularProgress,
  Chip,
} from "@mui/material";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import LinkIcon from "@mui/icons-material/LinkRounded";
import ArrowForwardIcon from "@mui/icons-material/ArrowForwardRounded";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { addExternalRepo, pollJob } from "../api";

const STEPS = [
  { key: "cloning", label: "Cloning repository" },
  { key: "running", label: "Running analysis tools" },
  { key: "completed", label: "Analysis complete" },
];

function getStepIndex(status: string | undefined) {
  if (!status) return -1;
  if (status === "cloning") return 0;
  if (status === "running") return 1;
  if (status === "completed") return 2;
  return -1;
}

export default function Analyze() {
  const [url, setUrl] = useState("");
  const [jobId, setJobId] = useState<string | null>(null);
  const [repositoryId, setRepositoryId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: () => addExternalRepo(url.trim()),
    onSuccess: (data) => {
      if (!data.jobId) {
        navigate(`/repositories/${data.repositoryId}/analysis`);
        return;
      }
      setJobId(data.jobId);
      setRepositoryId(data.repositoryId);
      setError(null);
    },
    onError: (err: any) => {
      setError(err?.response?.data?.message ?? "Failed to start analysis");
    },
  });

  const { data: job } = useQuery({
    queryKey: ["job", jobId],
    queryFn: () => pollJob(jobId!),
    enabled: !!jobId,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === "completed" || status === "failed") return false;
      return 2000;
    },
  });

  useEffect(() => {
    if (job?.status !== "completed" || !repositoryId) return;
    void queryClient.invalidateQueries({ queryKey: ["repos"] });
    navigate(`/repositories/${repositoryId}/analysis`);
  }, [job?.status, repositoryId, queryClient, navigate]);

  const isRunning =
    !!jobId && job?.status !== "completed" && job?.status !== "failed";
  const isFailed = job?.status === "failed";
  const currentStep = getStepIndex(job?.status);

  return (
    <Box
      sx={{
        minHeight: "calc(100vh - 64px)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        p: { xs: 3, md: 4 },
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        style={{ width: "100%", maxWidth: 560 }}
      >
        {/* Header */}
        <Box sx={{ textAlign: "center", mb: 5 }}>
          <Typography
            sx={{
              fontFamily: '"Space Mono",monospace',
              fontSize: { xs: 28, md: 36 },
              fontWeight: 700,
              lineHeight: 1.2,
              mb: 1.5,
            }}
          >
            Analyze any repo
          </Typography>
          <Typography
            sx={{ fontSize: 14, color: "text.secondary", lineHeight: 1.7 }}
          >
            Paste a public GitHub URL to run a full static analysis — security,
            code quality, secrets, and duplication — then chat with the results.
          </Typography>
        </Box>

        {/* Input card */}
        <Box
          sx={{
            bgcolor: "background.paper",
            border: "1px solid",
            borderColor: isRunning
              ? "rgba(0,212,255,0.3)"
              : error || isFailed
                ? "rgba(255,68,85,0.3)"
                : "divider",
            borderRadius: 2,
            p: 3,
            mb: 2,
            transition: "border-color 0.3s",
          }}
        >
          <TextField
            fullWidth
            placeholder="https://github.com/owner/repository"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={isRunning || mutation.isPending}
            onKeyDown={(e) => {
              if (e.key === "Enter" && url.trim()) mutation.mutate();
            }}
            InputProps={{
              startAdornment: (
                <LinkIcon
                  sx={{ color: "text.disabled", fontSize: 18, mr: 1.5 }}
                />
              ),
            }}
            sx={{
              mb: 2,
              "& .MuiOutlinedInput-root": {
                fontSize: 14,
                "& fieldset": { borderColor: "divider" },
                "&:hover fieldset": { borderColor: "primary.main" },
                "&.Mui-focused fieldset": { borderColor: "primary.main" },
              },
            }}
          />

          <Button
            fullWidth
            variant="contained"
            onClick={() => mutation.mutate()}
            disabled={!url.trim() || isRunning || mutation.isPending}
            endIcon={
              !isRunning && !mutation.isPending ? (
                <ArrowForwardIcon />
              ) : undefined
            }
            sx={{ py: 1.5, fontSize: 14, fontWeight: 600 }}
          >
            {mutation.isPending || isRunning ? (
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                <CircularProgress size={15} sx={{ color: "inherit" }} />
                <span>
                  {job?.status === "cloning"
                    ? "Cloning repository…"
                    : job?.status === "running"
                      ? "Running analysis…"
                      : "Starting…"}
                </span>
              </Box>
            ) : (
              "Run Analysis"
            )}
          </Button>

          {/* Progress steps */}
          {isRunning && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              transition={{ duration: 0.3 }}
            >
              <Box
                sx={{
                  mt: 3,
                  pt: 2.5,
                  borderTop: "1px solid",
                  borderColor: "divider",
                  display: "flex",
                  flexDirection: "column",
                  gap: 1.5,
                }}
              >
                {STEPS.map((step, i) => {
                  const done = i < currentStep;
                  const active = i === currentStep;
                  return (
                    <Box
                      key={step.key}
                      sx={{ display: "flex", alignItems: "center", gap: 1.5 }}
                    >
                      <Box
                        sx={{
                          width: 20,
                          height: 20,
                          borderRadius: "50%",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                          bgcolor: done
                            ? "rgba(0,255,136,0.15)"
                            : active
                              ? "rgba(0,212,255,0.15)"
                              : "rgba(255,255,255,0.04)",
                          border: "1px solid",
                          borderColor: done
                            ? "rgba(0,255,136,0.4)"
                            : active
                              ? "rgba(0,212,255,0.4)"
                              : "rgba(255,255,255,0.1)",
                        }}
                      >
                        {done ? (
                          <CheckCircleOutlineIcon
                            sx={{ fontSize: 12, color: "#00ff88" }}
                          />
                        ) : active ? (
                          <CircularProgress
                            size={10}
                            sx={{ color: "primary.main" }}
                          />
                        ) : (
                          <Box
                            sx={{
                              width: 6,
                              height: 6,
                              borderRadius: "50%",
                              bgcolor: "rgba(255,255,255,0.2)",
                            }}
                          />
                        )}
                      </Box>
                      <Typography
                        sx={{
                          fontSize: 12,
                          fontFamily: '"Space Mono",monospace',
                          color: done
                            ? "#00ff88"
                            : active
                              ? "primary.main"
                              : "text.disabled",
                        }}
                      >
                        {step.label}
                      </Typography>
                    </Box>
                  );
                })}
              </Box>
            </motion.div>
          )}

          {/* Errors */}
          {error && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
          {isFailed && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {job?.error ?? "Analysis failed. Please try again."}
            </Alert>
          )}
        </Box>

        {/* Feature chips */}
        {!isRunning && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3 }}
          >
            <Box
              sx={{
                display: "flex",
                gap: 1,
                flexWrap: "wrap",
                justifyContent: "center",
              }}
            >
              {[
                "Security scanning",
                "Code quality",
                "Secret detection",
                "AI summary",
                "Chatbot",
              ].map((label) => (
                <Chip
                  key={label}
                  label={label}
                  size="small"
                  sx={{
                    fontSize: 11,
                    bgcolor: "rgba(0,212,255,0.05)",
                    color: "text.disabled",
                    border: "1px solid rgba(0,212,255,0.1)",
                  }}
                />
              ))}
            </Box>
          </motion.div>
        )}
      </motion.div>
    </Box>
  );
}
