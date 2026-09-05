import { useState } from "react";
import {
  Box,
  Typography,
  TextField,
  Button,
  Alert,
  CircularProgress,
} from "@mui/material";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import LinkIcon from "@mui/icons-material/LinkRounded";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { addExternalRepo, pollJob } from "../api";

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
        // Repo already exists, go straight to it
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

  // Poll job until complete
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

  // Navigate to repo page when job completes
  if (job?.status === "completed" && repositoryId) {
    queryClient.invalidateQueries({ queryKey: ["repos"] });
    navigate(`/repositories/${repositoryId}/analysis`);
  }

  const isRunning =
    !!jobId && job?.status !== "completed" && job?.status !== "failed";
  const isFailed = job?.status === "failed";

  return (
    <Box sx={{ p: { xs: 3, md: 4 }, maxWidth: 600 }}>
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <Box sx={{ mb: 4 }}>
          <Typography variant="h4" sx={{ fontSize: 26, mb: 0.5 }}>
            Analyze Repository
          </Typography>
          <Typography sx={{ fontSize: 14, color: "text.secondary" }}>
            Enter any public GitHub repository URL to run a full analysis and
            add it to your collection
          </Typography>
        </Box>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1 }}
      >
        <Box
          sx={{
            bgcolor: "background.paper",
            border: "1px solid",
            borderColor: "divider",
            borderRadius: 2,
            p: 3,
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
                  sx={{ color: "text.disabled", fontSize: 18, mr: 1 }}
                />
              ),
            }}
            sx={{ mb: 2 }}
          />

          <Button
            fullWidth
            variant="contained"
            onClick={() => mutation.mutate()}
            disabled={!url.trim() || isRunning || mutation.isPending}
            sx={{ py: 1.4, fontSize: 14 }}
          >
            {mutation.isPending || isRunning ? (
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                <CircularProgress size={16} sx={{ color: "inherit" }} />
                <span>{job?.step ?? "Starting…"}</span>
              </Box>
            ) : (
              "Run Analysis"
            )}
          </Button>

          {/* Job progress */}
          {isRunning && job && (
            <Box sx={{ mt: 2 }}>
              <Typography
                sx={{
                  fontFamily: '"Space Mono",monospace',
                  fontSize: 11,
                  color: "primary.main",
                  textAlign: "center",
                }}
              >
                {job.step}
              </Typography>
            </Box>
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

        {/* Info box */}
        <Box
          sx={{
            mt: 2,
            p: 2,
            bgcolor: "rgba(0,212,255,0.04)",
            border: "1px solid rgba(0,212,255,0.12)",
            borderRadius: 2,
          }}
        >
          <Typography
            sx={{ fontSize: 12, color: "text.disabled", lineHeight: 1.7 }}
          >
            The repository will be added to your dashboard as an external repo.
            You can generate an AI summary and use the chatbot after analysis
            completes. Only public repositories are supported.
          </Typography>
        </Box>
      </motion.div>
    </Box>
  );
}
