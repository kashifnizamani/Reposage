import { Box, Typography, Chip, Skeleton, Button } from "@mui/material";
import { useOutletContext } from "react-router-dom";
import { motion } from "framer-motion";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import PlayArrowIcon from "@mui/icons-material/PlayArrowRounded";
import type { RepoDetail, AnalysisJob } from "../types";

interface OutletContext {
  repo: RepoDetail | undefined;
  job: AnalysisJob | null;
  isStarting: boolean;
  handleAnalyze: () => void;
}

export default function RepoAiSummary() {
  const { repo, handleAnalyze } = useOutletContext<OutletContext>();

  const latestReport = repo?.latestReport;
  const aiStatus = latestReport?.aiStatus;
  const aiSummary = latestReport?.aiSummary;

  // No analysis run yet
  if (!latestReport) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
      >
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
            Run an analysis first to generate an AI summary
          </Typography>
          <Button
            variant="outlined"
            startIcon={<PlayArrowIcon />}
            onClick={handleAnalyze}
          >
            Run Analysis
          </Button>
        </Box>
      </motion.div>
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

        {/* Failed */}
        {aiStatus === "failed" && (
          <Typography sx={{ fontSize: 13, color: "error.main" }}>
            AI summary could not be generated for this analysis. Try running the
            analysis again.
          </Typography>
        )}

        {/* Ready */}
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
