import { Box, Typography, Chip, Skeleton, Button, Alert } from "@mui/material";
import { useOutletContext, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import PlayArrowIcon from "@mui/icons-material/PlayArrowRounded";
import type { RepoDetail, AnalysisJob } from "../types";
import { useState } from "react";
import { generateSummary } from "../api";
import { useQueryClient } from "@tanstack/react-query";

interface OutletContext {
  repo: RepoDetail | undefined;
  job: AnalysisJob | null;
  isStarting: boolean;
  handleAnalyze: () => void;
}

export default function RepoAiSummary() {
  const { repo, handleAnalyze } = useOutletContext<OutletContext>();
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const latestReport = repo?.latestReport;
  const aiStatus = latestReport?.aiStatus;
  const aiSummary = latestReport?.aiSummary;
  const { repoId } = useParams<{ repoId: string }>();
  const queryClient = useQueryClient();

  const handleGenerate = async () => {
    if (!latestReport) return;
    setGenerating(true);
    setError(null);
    try {
      await generateSummary(latestReport.id);
      await queryClient.invalidateQueries({ queryKey: ["repo", repoId] });
    } catch {
      setError("Summary could not be started. Please try again.");
    } finally {
      setGenerating(false);
    }
  };

  // No report at all
  if (!latestReport) {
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
        <Typography
          sx={{
            fontFamily: '"Space Mono",monospace',
            fontSize: 14,
            color: "text.secondary",
            mb: 1,
          }}
        >
          No analysis run yet
        </Typography>
        <Typography sx={{ fontSize: 13, color: "text.disabled", mb: 3 }}>
          Run an analysis first to enable AI summary
        </Typography>
        <Button
          variant="outlined"
          startIcon={<PlayArrowIcon />}
          onClick={handleAnalyze}
        >
          Run Analysis
        </Button>
      </Box>
    );
  }

  // Report exists but summary not generated yet, or failed
  if (aiStatus === "none" || aiStatus === "failed") {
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
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        <AutoAwesomeIcon sx={{ fontSize: 32, color: "primary.main", mb: 2 }} />
        <Typography
          sx={{
            fontFamily: '"Space Mono",monospace',
            fontSize: 14,
            color: "text.secondary",
            mb: 1,
          }}
        >
          {aiStatus === "failed"
            ? "Summary generation failed"
            : "No AI summary yet"}
        </Typography>
        <Typography sx={{ fontSize: 13, color: "text.disabled", mb: 3 }}>
          Generate an AI summary for the latest analysis
        </Typography>
        <Button
          variant="contained"
          startIcon={<AutoAwesomeIcon />}
          onClick={handleGenerate}
          disabled={generating}
        >
          {generating ? "Starting…" : "Generate Summary"}
        </Button>
      </Box>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <Box
        sx={{
          bgcolor: "background.paper",
          border: "1px solid",
          borderColor:
            aiStatus === "pending" ? "rgba(0,212,255,0.2)" : "divider",
          borderRadius: 2,
          p: 3,
        }}
      >
        {/* Header */}
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 3 }}>
          <AutoAwesomeIcon sx={{ fontSize: 16, color: "primary.main" }} />
          <Typography
            sx={{
              fontFamily: '"Space Mono",monospace',
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            AI Summary
          </Typography>
          {aiStatus === "pending" && (
            <Chip
              label="Generating…"
              size="small"
              sx={{
                fontSize: 10,
                bgcolor: "rgba(0,212,255,0.08)",
                color: "primary.main",
                border: "1px solid rgba(0,212,255,0.2)",
              }}
            />
          )}
        </Box>

        {/* Pending skeleton */}
        {aiStatus === "pending" && (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
            <Skeleton variant="text" width="90%" sx={{ bgcolor: "#1e2d3d" }} />
            <Skeleton variant="text" width="78%" sx={{ bgcolor: "#1e2d3d" }} />
            <Skeleton
              variant="text"
              width="65%"
              sx={{ bgcolor: "#1e2d3d", mb: 1 }}
            />
            <Skeleton
              variant="rectangular"
              height={100}
              sx={{ bgcolor: "#1e2d3d", borderRadius: 1, mb: 1 }}
            />
            <Box sx={{ display: "flex", gap: 1 }}>
              <Skeleton
                variant="rectangular"
                width={120}
                height={28}
                sx={{ bgcolor: "#1e2d3d", borderRadius: 4 }}
              />
              <Skeleton
                variant="rectangular"
                width={150}
                height={28}
                sx={{ bgcolor: "#1e2d3d", borderRadius: 4 }}
              />
            </Box>
          </Box>
        )}

        {/* Ready */}
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        {latestReport.embeddingStatus === "pending" && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Preparing chat sources. The summary is available while indexing
            finishes.
          </Alert>
        )}
        {aiStatus === "ready" &&
          ["none", "failed"].includes(latestReport.embeddingStatus) && (
            <Alert
              severity="warning"
              sx={{ mb: 2 }}
              action={
                <Button disabled={generating} onClick={handleGenerate}>
                  Retry
                </Button>
              }
            >
              Chat sources are not ready. Regenerate the summary and index to
              enable chat.
            </Alert>
          )}
        {aiStatus === "ready" && aiSummary && (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {/* Executive Summary */}
            <Box>
              <Typography
                sx={{
                  fontFamily: '"Space Mono",monospace',
                  fontSize: 11,
                  color: "text.disabled",
                  letterSpacing: ".08em",
                  textTransform: "uppercase",
                  mb: 1.5,
                }}
              >
                Executive Summary
              </Typography>
              <Typography
                sx={{ fontSize: 14, color: "text.secondary", lineHeight: 1.8 }}
              >
                {aiSummary.executiveSummary}
              </Typography>
            </Box>

            {/* Top Priorities */}
            <Box>
              <Typography
                sx={{
                  fontFamily: '"Space Mono",monospace',
                  fontSize: 11,
                  color: "text.disabled",
                  letterSpacing: ".08em",
                  textTransform: "uppercase",
                  mb: 1.5,
                }}
              >
                Top Priorities
              </Typography>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
                {aiSummary.topPriorities.map((item, i) => (
                  <Box
                    key={i}
                    sx={{ display: "flex", gap: 2, alignItems: "flex-start" }}
                  >
                    <Typography
                      sx={{
                        fontFamily: '"Space Mono",monospace',
                        fontSize: 11,
                        color: "primary.main",
                        mt: 0.3,
                        minWidth: 18,
                      }}
                    >
                      {i + 1}.
                    </Typography>
                    <Typography
                      sx={{
                        fontSize: 13,
                        color: "text.primary",
                        lineHeight: 1.7,
                      }}
                    >
                      {item}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </Box>

            {/* Quick Wins */}
            <Box>
              <Typography
                sx={{
                  fontFamily: '"Space Mono",monospace',
                  fontSize: 11,
                  color: "text.disabled",
                  letterSpacing: ".08em",
                  textTransform: "uppercase",
                  mb: 1.5,
                }}
              >
                Quick Wins
              </Typography>
              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                {aiSummary.quickWins.map((win, i) => (
                  <Chip
                    key={i}
                    label={win}
                    size="small"
                    sx={{
                      fontSize: 12,
                      bgcolor: "rgba(0,255,136,0.06)",
                      color: "#00ff88",
                      border: "1px solid rgba(0,255,136,0.2)",
                      height: "auto",
                      py: 0.5,
                      "& .MuiChip-label": { whiteSpace: "normal" },
                    }}
                  />
                ))}
              </Box>
            </Box>
          </Box>
        )}
      </Box>
    </motion.div>
  );
}
