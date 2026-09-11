import {
  Box,
  Typography,
  Grid,
  Chip,
  CircularProgress,
  Alert,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getDashboardStats } from "../api";
import WarningAmberIcon from "@mui/icons-material/WarningAmberRounded";
import TrendingUpIcon from "@mui/icons-material/TrendingUpRounded";
import StorageIcon from "@mui/icons-material/StorageRounded";
import BugReportIcon from "@mui/icons-material/BugReportRounded";

function healthColor(score: number | null): string {
  if (score === null) return "#3d5570";
  if (score >= 75) return "#00ff88";
  if (score >= 50) return "#ffb340";
  return "#ff4455";
}

function timeAgo(date: string): string {
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  const hrs = Math.floor(mins / 60);
  const days = Math.floor(hrs / 24);
  if (days > 0) return `${days}d ago`;
  if (hrs > 0) return `${hrs}h ago`;
  if (mins > 0) return `${mins}m ago`;
  return "just now";
}

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const {
    data: stats,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: getDashboardStats,
    staleTime: 30_000,
  });

  if (isLoading) {
    return (
      <Box
        sx={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          height: "60vh",
        }}
      >
        <CircularProgress size={32} sx={{ color: "primary.main" }} />
      </Box>
    );
  }

  if (error) {
    return (
      <Box sx={{ p: 4 }}>
        <Alert severity="error">Failed to load dashboard.</Alert>
      </Box>
    );
  }

  const statCards = [
    {
      label: "Portfolio Health",
      value: stats?.avgHealthScore !== null ? `${stats?.avgHealthScore}` : "—",
      sub: "average score",
      color: healthColor(stats?.avgHealthScore),
      icon: <TrendingUpIcon sx={{ fontSize: 18 }} />,
    },
    {
      label: "Repos Tracked",
      value: stats?.totalRepos ?? 0,
      sub: `${stats?.analyzedRepos ?? 0} analyzed`,
      color: "#00d4ff",
      icon: <StorageIcon sx={{ fontSize: 18 }} />,
    },
    {
      label: "Total Issues",
      value: stats?.totalIssues ?? 0,
      sub: "across all repos",
      color: "#ffb340",
      icon: <BugReportIcon sx={{ fontSize: 18 }} />,
    },
    {
      label: "Critical Issues",
      value: stats?.criticalIssues ?? 0,
      sub: "need immediate fix",
      color: stats?.criticalIssues > 0 ? "#ff4455" : "#00ff88",
      icon: <WarningAmberIcon sx={{ fontSize: 18 }} />,
    },
  ];

  return (
    <Box sx={{ p: { xs: 3, md: 4 } }}>
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <Box sx={{ mb: 4 }}>
          <Typography
            sx={{
              fontFamily: '"Space Mono",monospace',
              fontSize: 26,
              fontWeight: 700,
              mb: 0.5,
            }}
          >
            Good {getGreeting()}, {user?.username}
          </Typography>
          <Typography sx={{ fontSize: 14, color: "text.secondary" }}>
            Here's your codebase health overview
          </Typography>
        </Box>
      </motion.div>

      {/* Stat cards */}
      <Grid container spacing={2} sx={{ mb: 4 }}>
        {statCards.map((stat, i) => (
          <Grid item xs={6} md={3} key={stat.label}>
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: i * 0.07 }}
            >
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
                    bottom: 0,
                    left: 0,
                    right: 0,
                    height: 2,
                    background: stat.color,
                  },
                }}
              >
                <Box
                  sx={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    mb: 1,
                  }}
                >
                  <Typography
                    sx={{
                      fontFamily: '"Space Mono",monospace',
                      fontSize: 32,
                      fontWeight: 700,
                      color: stat.color,
                      lineHeight: 1,
                    }}
                  >
                    {stat.value}
                  </Typography>
                  <Box sx={{ color: stat.color, opacity: 0.6 }}>
                    {stat.icon}
                  </Box>
                </Box>
                <Typography
                  sx={{
                    fontSize: 13,
                    color: "text.primary",
                    fontWeight: 500,
                    mb: 0.3,
                  }}
                >
                  {stat.label}
                </Typography>
                <Typography sx={{ fontSize: 11, color: "text.disabled" }}>
                  {stat.sub}
                </Typography>
              </Box>
            </motion.div>
          </Grid>
        ))}
      </Grid>

      {/* Bottom two columns */}
      <Grid container spacing={3}>
        {/* Needs attention */}
        <Grid item xs={12} md={6}>
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.3 }}
          >
            <Box
              sx={{
                bgcolor: "background.paper",
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
                p: 2.5,
                height: "100%",
              }}
            >
              <Box
                sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2.5 }}
              >
                <WarningAmberIcon sx={{ fontSize: 15, color: "#ff4455" }} />
                <Typography
                  sx={{
                    fontFamily: '"Space Mono",monospace',
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  Needs Attention
                </Typography>
              </Box>

              {stats?.needsAttention?.length === 0 ? (
                <Box sx={{ textAlign: "center", py: 4 }}>
                  <Typography sx={{ fontSize: 13, color: "text.disabled" }}>
                    All repos are healthy
                  </Typography>
                </Box>
              ) : (
                <Box
                  sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}
                >
                  {stats?.needsAttention?.map((repo: any) => (
                    <Box
                      key={repo.id}
                      onClick={() =>
                        navigate(`/repositories/${repo.id}/analysis`)
                      }
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        p: 1.5,
                        borderRadius: 1.5,
                        cursor: "pointer",
                        border: "1px solid",
                        borderColor: "divider",
                        "&:hover": {
                          borderColor: "rgba(255,68,85,0.3)",
                          bgcolor: "rgba(255,68,85,0.04)",
                        },
                        transition: "all .2s",
                      }}
                    >
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography
                          sx={{
                            fontFamily: '"Space Mono",monospace',
                            fontSize: 12,
                            fontWeight: 700,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {repo.name}
                        </Typography>
                        <Typography
                          sx={{ fontSize: 11, color: "text.disabled" }}
                        >
                          {repo.totalIssues} issues · {repo.language}
                        </Typography>
                      </Box>
                      <Box
                        sx={{
                          ml: 2,
                          flexShrink: 0,
                          bgcolor: "rgba(255,68,85,0.1)",
                          border: "1px solid rgba(255,68,85,0.3)",
                          borderRadius: 1,
                          px: 1,
                          py: 0.4,
                        }}
                      >
                        <Typography
                          sx={{
                            fontFamily: '"Space Mono",monospace',
                            fontSize: 13,
                            fontWeight: 700,
                            color: "#ff4455",
                          }}
                        >
                          {repo.healthScore}
                        </Typography>
                      </Box>
                    </Box>
                  ))}
                </Box>
              )}
            </Box>
          </motion.div>
        </Grid>

        {/* Recent activity */}
        <Grid item xs={12} md={6}>
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.35 }}
          >
            <Box
              sx={{
                bgcolor: "background.paper",
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
                p: 2.5,
                height: "100%",
              }}
            >
              <Box
                sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2.5 }}
              >
                <TrendingUpIcon sx={{ fontSize: 15, color: "primary.main" }} />
                <Typography
                  sx={{
                    fontFamily: '"Space Mono",monospace',
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  Recent Analyses
                </Typography>
              </Box>

              {stats?.recentActivity?.length === 0 ? (
                <Box sx={{ textAlign: "center", py: 4 }}>
                  <Typography sx={{ fontSize: 13, color: "text.disabled" }}>
                    No analyses run yet
                  </Typography>
                </Box>
              ) : (
                <Box
                  sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}
                >
                  {stats?.recentActivity?.map((activity: any) => (
                    <Box
                      key={activity.id}
                      onClick={() =>
                        navigate(`/repositories/${activity.repoId}/analysis`)
                      }
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        p: 1.5,
                        borderRadius: 1.5,
                        cursor: "pointer",
                        border: "1px solid",
                        borderColor: "divider",
                        "&:hover": {
                          borderColor: "rgba(0,212,255,0.3)",
                          bgcolor: "rgba(0,212,255,0.04)",
                        },
                        transition: "all .2s",
                      }}
                    >
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography
                          sx={{
                            fontFamily: '"Space Mono",monospace',
                            fontSize: 12,
                            fontWeight: 700,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {activity.repoName}
                        </Typography>
                        <Typography
                          sx={{ fontSize: 11, color: "text.disabled" }}
                        >
                          {activity.totalIssues} issues found
                        </Typography>
                      </Box>
                      <Box sx={{ ml: 2, flexShrink: 0, textAlign: "right" }}>
                        <Typography
                          sx={{
                            fontFamily: '"Space Mono",monospace',
                            fontSize: 13,
                            fontWeight: 700,
                            color: healthColor(activity.healthScore),
                          }}
                        >
                          {activity.healthScore ?? "—"}
                        </Typography>
                        <Typography
                          sx={{ fontSize: 10, color: "text.disabled" }}
                        >
                          {timeAgo(activity.createdAt)}
                        </Typography>
                      </Box>
                    </Box>
                  ))}
                </Box>
              )}
            </Box>
          </motion.div>
        </Grid>
      </Grid>
    </Box>
  );
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "morning";
  if (h < 17) return "afternoon";
  return "evening";
}
