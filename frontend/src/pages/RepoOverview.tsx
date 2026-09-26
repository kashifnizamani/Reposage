import {
  Box,
  Typography,
  Grid,
  Chip,
  Button,
  LinearProgress,
} from "@mui/material";
import { useOutletContext, useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import PlayArrowIcon from "@mui/icons-material/PlayArrowRounded";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import BugReportIcon from "@mui/icons-material/BugReportRounded";
import SecurityIcon from "@mui/icons-material/SecurityRounded";
import CodeIcon from "@mui/icons-material/CodeRounded";
import ContentCopyIcon from "@mui/icons-material/CopyAllRounded";
import HealthRing from "../components/common/HealthRing";
import type { RepoDetail, AnalysisJob } from "../types";

interface OutletContext {
  repo: RepoDetail | undefined;
  job: AnalysisJob | null;
  isStarting: boolean;
  handleAnalyze: () => void;
}

const severityColor: Record<string, string> = {
  critical: "#ff4455",
  high: "#ff8c42",
  medium: "#ffb340",
  low: "#00bfff",
};

export default function RepoOverview() {
  const { repo, handleAnalyze } = useOutletContext<OutletContext>();
  const { repoId } = useParams();
  const navigate = useNavigate();
  const report = repo?.latestReport ?? null;

  // No analysis yet
  if (!report) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <Box
          sx={{
            textAlign: "center",
            py: 14,
            bgcolor: "background.paper",
            border: "1px solid",
            borderColor: "divider",
            borderRadius: 2,
          }}
        >
          <Box
            sx={{
              width: 64,
              height: 64,
              borderRadius: "50%",
              bgcolor: "rgba(0,212,255,0.08)",
              border: "1px solid rgba(0,212,255,0.2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              mx: "auto",
              mb: 3,
            }}
          >
            <BugReportIcon sx={{ fontSize: 28, color: "primary.main" }} />
          </Box>
          <Typography
            sx={{
              fontFamily: '"Space Mono",monospace',
              fontSize: 16,
              fontWeight: 700,
              mb: 1,
            }}
          >
            No analysis yet
          </Typography>
          <Typography
            sx={{
              fontSize: 13,
              color: "text.secondary",
              mb: 4,
              maxWidth: 340,
              mx: "auto",
            }}
          >
            Run your first analysis to get a full picture of this repository's
            health, security issues, and code quality.
          </Typography>
          <Button
            variant="contained"
            startIcon={<PlayArrowIcon />}
            onClick={handleAnalyze}
            sx={{ px: 4, py: 1.4 }}
          >
            Run First Analysis
          </Button>
        </Box>
      </motion.div>
    );
  }

  const totalIssues = report.totalIssues;
  const categories = [
    {
      label: "Security",
      count: report.securityCount,
      icon: <SecurityIcon sx={{ fontSize: 14 }} />,
      color: "#ff4455",
      bg: "rgba(255,68,85,0.08)",
      border: "rgba(255,68,85,0.2)",
    },
    {
      label: "Code Quality",
      count: report.codeQualityCount,
      icon: <CodeIcon sx={{ fontSize: 14 }} />,
      color: "#00d4ff",
      bg: "rgba(0,212,255,0.08)",
      border: "rgba(0,212,255,0.2)",
    },
    {
      label: "Secrets",
      count: report.secretsCount,
      icon: <SecurityIcon sx={{ fontSize: 14 }} />,
      color: "#ff8c42",
      bg: "rgba(255,140,66,0.08)",
      border: "rgba(255,140,66,0.2)",
    },
    {
      label: "Duplication",
      count: report.duplicationCount,
      icon: <ContentCopyIcon sx={{ fontSize: 14 }} />,
      color: "#a855f7",
      bg: "rgba(168,85,247,0.08)",
      border: "rgba(168,85,247,0.2)",
    },
  ];

  const severities = [
    { label: "Critical", count: report.critical, color: "#ff4455" },
    { label: "High", count: report.high, color: "#ff8c42" },
    { label: "Medium", count: report.medium, color: "#ffb340" },
    { label: "Low", count: report.low, color: "#00bfff" },
  ];

  const topIssues = report.issues.slice(0, 5);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <Grid container spacing={3}>
        {/* Left column */}
        <Grid item xs={12} md={4}>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
            {/* Health ring card */}
            <Box
              sx={{
                bgcolor: "background.paper",
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
                p: 3,
                textAlign: "center",
              }}
            >
              <Box sx={{ display: "flex", justifyContent: "center", mb: 2 }}>
                <HealthRing score={repo?.healthScore ?? null} size={160} />
              </Box>
              <Typography
                sx={{
                  fontFamily: '"Space Mono",monospace',
                  fontSize: 11,
                  color: "text.disabled",
                  letterSpacing: ".08em",
                  textTransform: "uppercase",
                  mb: 1,
                }}
              >
                Last analyzed
              </Typography>
              <Typography sx={{ fontSize: 13, color: "text.secondary" }}>
                {report.createdAt
                  ? new Date(report.createdAt).toLocaleString()
                  : "—"}
              </Typography>
            </Box>

            {/* Severity breakdown */}
            <Box
              sx={{
                bgcolor: "background.paper",
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
                p: 3,
              }}
            >
              <Typography
                sx={{
                  fontFamily: '"Space Mono",monospace',
                  fontSize: 11,
                  color: "text.disabled",
                  letterSpacing: ".08em",
                  textTransform: "uppercase",
                  mb: 2.5,
                }}
              >
                By Severity
              </Typography>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                {severities.map((s) => (
                  <Box key={s.label}>
                    <Box
                      sx={{
                        display: "flex",
                        justifyContent: "space-between",
                        mb: 0.8,
                      }}
                    >
                      <Typography
                        sx={{
                          fontSize: 12,
                          color: s.color,
                          fontFamily: '"Space Mono",monospace',
                        }}
                      >
                        {s.label}
                      </Typography>
                      <Typography
                        sx={{
                          fontSize: 12,
                          color: "text.secondary",
                          fontFamily: '"Space Mono",monospace',
                        }}
                      >
                        {s.count}
                      </Typography>
                    </Box>
                    <LinearProgress
                      variant="determinate"
                      value={
                        totalIssues > 0 ? (s.count / totalIssues) * 100 : 0
                      }
                      sx={{
                        height: 4,
                        borderRadius: 2,
                        bgcolor: "rgba(255,255,255,0.04)",
                        "& .MuiLinearProgress-bar": {
                          bgcolor: s.color,
                          borderRadius: 2,
                        },
                      }}
                    />
                  </Box>
                ))}
              </Box>
            </Box>
          </Box>
        </Grid>

        {/* Right column */}
        <Grid item xs={12} md={8}>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
            {/* Category cards */}
            <Grid container spacing={2}>
              {categories.map((cat) => (
                <Grid item xs={6} key={cat.label}>
                  <Box
                    sx={{
                      bgcolor: "background.paper",
                      border: "1px solid",
                      borderColor: "divider",
                      borderRadius: 2,
                      p: 2.5,
                      position: "relative",
                      overflow: "hidden",
                      "&::after": {
                        content: '""',
                        position: "absolute",
                        top: 0,
                        left: 0,
                        right: 0,
                        height: 2,
                        background: cat.color,
                      },
                    }}
                  >
                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        mb: 1.5,
                      }}
                    >
                      <Box
                        sx={{
                          width: 28,
                          height: 28,
                          borderRadius: 1,
                          bgcolor: cat.bg,
                          border: `1px solid ${cat.border}`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: cat.color,
                        }}
                      >
                        {cat.icon}
                      </Box>
                      <Typography
                        sx={{ fontSize: 12, color: "text.secondary" }}
                      >
                        {cat.label}
                      </Typography>
                    </Box>
                    <Typography
                      sx={{
                        fontFamily: '"Space Mono",monospace',
                        fontSize: 28,
                        fontWeight: 700,
                        color: cat.color,
                        lineHeight: 1,
                      }}
                    >
                      {cat.count}
                    </Typography>
                    <Typography
                      sx={{ fontSize: 11, color: "text.disabled", mt: 0.5 }}
                    >
                      {totalIssues > 0
                        ? Math.round((cat.count / totalIssues) * 100)
                        : 0}
                      % of total
                    </Typography>
                  </Box>
                </Grid>
              ))}
            </Grid>

            {/* AI Summary preview */}
            {report.aiStatus === "ready" && report.aiSummary && (
              <Box
                sx={{
                  bgcolor: "background.paper",
                  border: "1px solid",
                  borderColor: "rgba(0,212,255,0.2)",
                  borderRadius: 2,
                  p: 3,
                }}
              >
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    mb: 2,
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <AutoAwesomeIcon
                      sx={{ fontSize: 15, color: "primary.main" }}
                    />
                    <Typography
                      sx={{
                        fontFamily: '"Space Mono",monospace',
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    >
                      AI Summary
                    </Typography>
                  </Box>
                  <Button
                    size="small"
                    onClick={() => navigate(`/repositories/${repoId}/summary`)}
                    sx={{
                      fontFamily: '"Space Mono",monospace',
                      fontSize: 10,
                      textTransform: "none",
                      color: "primary.main",
                    }}
                  >
                    View full →
                  </Button>
                </Box>
                <Typography
                  sx={{
                    fontSize: 13,
                    color: "text.secondary",
                    lineHeight: 1.8,
                  }}
                >
                  {report.aiSummary.executiveSummary}
                </Typography>
                <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mt: 2 }}>
                  {report.aiSummary.quickWins.slice(0, 2).map((win, i) => (
                    <Chip
                      key={i}
                      label={win}
                      size="small"
                      sx={{
                        fontSize: 11,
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
            )}

            {/* AI summary prompt if not generated */}
            {report.aiStatus === "none" && (
              <Box
                sx={{
                  bgcolor: "background.paper",
                  border: "1px solid",
                  borderColor: "divider",
                  borderRadius: 2,
                  p: 3,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 2,
                }}
              >
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                  <AutoAwesomeIcon
                    sx={{ fontSize: 20, color: "text.disabled" }}
                  />
                  <Box>
                    <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.3 }}>
                      AI Summary not generated
                    </Typography>
                    <Typography sx={{ fontSize: 12, color: "text.disabled" }}>
                      Get an AI-powered analysis of your repository
                    </Typography>
                  </Box>
                </Box>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<AutoAwesomeIcon />}
                  onClick={() => navigate(`/repositories/${repoId}/summary`)}
                  sx={{ flexShrink: 0, fontSize: 12 }}
                >
                  Generate
                </Button>
              </Box>
            )}

            {/* Top issues preview */}
            <Box
              sx={{
                bgcolor: "background.paper",
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
                p: 3,
              }}
            >
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  mb: 2.5,
                }}
              >
                <Typography
                  sx={{
                    fontFamily: '"Space Mono",monospace',
                    fontSize: 11,
                    fontWeight: 700,
                  }}
                >
                  Top Issues
                </Typography>
                <Button
                  size="small"
                  onClick={() => navigate(`/repositories/${repoId}/analysis`)}
                  sx={{
                    fontFamily: '"Space Mono",monospace',
                    fontSize: 10,
                    textTransform: "none",
                    color: "primary.main",
                  }}
                >
                  View all {report.totalIssues} →
                </Button>
              </Box>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
                {topIssues.map((issue) => (
                  <Box
                    key={issue.id}
                    sx={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 1.5,
                      p: 1.5,
                      borderRadius: 1.5,
                      border: "1px solid",
                      borderColor: "divider",
                      bgcolor: "rgba(255,255,255,0.01)",
                    }}
                  >
                    <Box
                      sx={{
                        flexShrink: 0,
                        mt: 0.3,
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        bgcolor: severityColor[issue.severity] ?? "#3d5570",
                      }}
                    />
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Typography
                        sx={{
                          fontSize: 12,
                          fontWeight: 600,
                          lineHeight: 1.4,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {issue.title}
                      </Typography>
                      <Typography
                        sx={{
                          fontSize: 11,
                          color: "text.disabled",
                          fontFamily: '"Space Mono",monospace',
                          mt: 0.3,
                        }}
                      >
                        {issue.filePath}
                        {issue.line ? `:${issue.line}` : ""}
                      </Typography>
                    </Box>
                    <Chip
                      label={issue.severity}
                      size="small"
                      sx={{
                        flexShrink: 0,
                        fontSize: 9,
                        height: 18,
                        fontFamily: '"Space Mono",monospace',
                        bgcolor: `${severityColor[issue.severity]}18`,
                        color: severityColor[issue.severity],
                        border: `1px solid ${severityColor[issue.severity]}40`,
                      }}
                    />
                  </Box>
                ))}
              </Box>
            </Box>
          </Box>
        </Grid>
      </Grid>
    </motion.div>
  );
}
