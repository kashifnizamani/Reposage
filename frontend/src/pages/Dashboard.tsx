import {
  Box,
  Typography,
  Grid,
  CircularProgress,
  Alert,
  Chip,
  Button,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getDashboardStats } from "../api";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import TrendingUpIcon from "@mui/icons-material/TrendingUpRounded";
import WarningAmberIcon from "@mui/icons-material/WarningAmberRounded";
import StorageIcon from "@mui/icons-material/StorageRounded";
import BugReportIcon from "@mui/icons-material/BugReportRounded";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import AddIcon from "@mui/icons-material/AddRounded";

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

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "morning";
  if (h < 17) return "afternoon";
  return "evening";
}

const CustomTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <Box
      sx={{
        bgcolor: "#0d1219",
        border: "1px solid #1e2d3d",
        borderRadius: 1.5,
        p: 1.5,
      }}
    >
      {payload.map((entry: any) => (
        <Box
          key={entry.name}
          sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}
        >
          <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
            {entry.name}
          </Typography>
          <Typography
            sx={{
              fontFamily: '"Space Mono",monospace',
              fontSize: 12,
              color: entry.color,
              fontWeight: 700,
            }}
          >
            {entry.value}
          </Typography>
        </Box>
      ))}
    </Box>
  );
};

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
          height: "80vh",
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

  // Health distribution for pie chart
  const healthDist = [
    {
      name: "Healthy (≥75)",
      value: stats?.healthDistribution?.healthy ?? 0,
      color: "#00ff88",
    },
    {
      name: "Fair (50–74)",
      value: stats?.healthDistribution?.fair ?? 0,
      color: "#ffb340",
    },
    {
      name: "Poor (<50)",
      value: stats?.healthDistribution?.poor ?? 0,
      color: "#ff4455",
    },
    {
      name: "Not analyzed",
      value: stats?.healthDistribution?.unanalyzed ?? 0,
      color: "#1e2d3d",
    },
  ].filter((d) => d.value > 0);

  // Category breakdown for bar
  const categoryData = [
    {
      name: "Security",
      value: stats?.totalByCategory?.security ?? 0,
      color: "#ff4455",
    },
    {
      name: "Code Quality",
      value: stats?.totalByCategory?.codeQuality ?? 0,
      color: "#00d4ff",
    },
    {
      name: "Secrets",
      value: stats?.totalByCategory?.secrets ?? 0,
      color: "#ff8c42",
    },
    {
      name: "Duplication",
      value: stats?.totalByCategory?.duplication ?? 0,
      color: "#a855f7",
    },
  ];

  const statCards = [
    {
      label: "Portfolio Health",
      value:
        stats?.avgHealthScore !== null && stats?.avgHealthScore !== undefined
          ? `${Math.round(stats.avgHealthScore)}`
          : "—",
      sub: "average across all repos",
      color: healthColor(stats?.avgHealthScore ?? null),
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
      value: (stats?.totalIssues ?? 0).toLocaleString(),
      sub: "across all repositories",
      color: "#ffb340",
      icon: <BugReportIcon sx={{ fontSize: 18 }} />,
    },
    {
      label: "Critical Issues",
      value: stats?.criticalIssues ?? 0,
      sub: "need immediate attention",
      color: (stats?.criticalIssues ?? 0) > 0 ? "#ff4455" : "#00ff88",
      icon: <WarningAmberIcon sx={{ fontSize: 18 }} />,
    },
  ];

  return (
    <Box sx={{ p: { xs: 3, md: 4 }, minHeight: "100vh" }}>
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            mb: 4,
            flexWrap: "wrap",
            gap: 2,
          }}
        >
          <Box>
            <Typography
              sx={{
                fontFamily: '"Space Mono",monospace',
                fontSize: { xs: 22, md: 28 },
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
          <Button
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={() => navigate("/analyze")}
            sx={{
              fontFamily: '"Space Mono",monospace',
              fontSize: 12,
              textTransform: "none",
            }}
          >
            Add Repository
          </Button>
        </Box>
      </motion.div>

      {/* Stat cards */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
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
                  height: "100%",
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
                    mb: 1.5,
                  }}
                >
                  <Typography
                    sx={{
                      fontFamily: '"Space Mono",monospace',
                      fontSize: { xs: 28, md: 32 },
                      fontWeight: 700,
                      color: stat.color,
                      lineHeight: 1,
                    }}
                  >
                    {stat.value}
                  </Typography>
                  <Box
                    sx={{
                      color: stat.color,
                      opacity: 0.5,
                      bgcolor: `${stat.color}18`,
                      border: `1px solid ${stat.color}30`,
                      borderRadius: 1,
                      p: 0.6,
                      display: "flex",
                    }}
                  >
                    {stat.icon}
                  </Box>
                </Box>
                <Typography
                  sx={{
                    fontSize: 13,
                    color: "text.primary",
                    fontWeight: 600,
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

      {/* Charts row */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        {/* Health distribution pie */}
        <Grid item xs={12} md={4}>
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
                p: 3,
                height: "100%",
              }}
            >
              <Typography
                sx={{
                  fontFamily: '"Space Mono",monospace',
                  fontSize: 12,
                  fontWeight: 700,
                  mb: 0.5,
                }}
              >
                Health Distribution
              </Typography>
              <Typography sx={{ fontSize: 12, color: "text.disabled", mb: 2 }}>
                Repos by health score range
              </Typography>

              {healthDist.length === 0 ? (
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    height: 200,
                  }}
                >
                  <Typography sx={{ fontSize: 12, color: "text.disabled" }}>
                    No data yet
                  </Typography>
                </Box>
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie
                      data={healthDist}
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={80}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {healthDist.map((entry, index) => (
                        <Cell
                          key={index}
                          fill={entry.color}
                          stroke="transparent"
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0d1219",
                        border: "1px solid #1e2d3d",
                        borderRadius: 8,
                        fontFamily: '"Space Mono",monospace',
                        fontSize: 11,
                      }}
                    />
                    <Legend
                      iconType="circle"
                      iconSize={8}
                      wrapperStyle={{
                        fontSize: 11,
                        color: "#7a9ab8",
                        fontFamily: '"Space Mono",monospace',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </Box>
          </motion.div>
        </Grid>

        {/* Issues by category */}
        <Grid item xs={12} md={8}>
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
                p: 3,
                height: "100%",
              }}
            >
              <Typography
                sx={{
                  fontFamily: '"Space Mono",monospace',
                  fontSize: 12,
                  fontWeight: 700,
                  mb: 0.5,
                }}
              >
                Issues by Category
              </Typography>
              <Typography sx={{ fontSize: 12, color: "text.disabled", mb: 3 }}>
                Total issues across all repositories
              </Typography>

              {categoryData.every((c) => c.value === 0) ? (
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    height: 200,
                  }}
                >
                  <Typography sx={{ fontSize: 12, color: "text.disabled" }}>
                    No issues found yet
                  </Typography>
                </Box>
              ) : (
                <Box
                  sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}
                >
                  {categoryData.map((cat) => {
                    const total = categoryData.reduce((s, c) => s + c.value, 0);
                    const pct =
                      total > 0 ? Math.round((cat.value / total) * 100) : 0;
                    return (
                      <Box key={cat.name}>
                        <Box
                          sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            mb: 0.8,
                          }}
                        >
                          <Box
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: 1,
                            }}
                          >
                            <Box
                              sx={{
                                width: 8,
                                height: 8,
                                borderRadius: "50%",
                                bgcolor: cat.color,
                              }}
                            />
                            <Typography
                              sx={{ fontSize: 13, color: "text.secondary" }}
                            >
                              {cat.name}
                            </Typography>
                          </Box>
                          <Box
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: 1.5,
                            }}
                          >
                            <Typography
                              sx={{ fontSize: 11, color: "text.disabled" }}
                            >
                              {pct}%
                            </Typography>
                            <Typography
                              sx={{
                                fontFamily: '"Space Mono",monospace',
                                fontSize: 13,
                                fontWeight: 700,
                                color: cat.color,
                                minWidth: 40,
                                textAlign: "right",
                              }}
                            >
                              {cat.value.toLocaleString()}
                            </Typography>
                          </Box>
                        </Box>
                        <Box
                          sx={{
                            bgcolor: "rgba(255,255,255,0.04)",
                            borderRadius: 1,
                            height: 6,
                            overflow: "hidden",
                          }}
                        >
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{
                              duration: 0.8,
                              delay: 0.5,
                              ease: "easeOut",
                            }}
                            style={{
                              height: "100%",
                              background: cat.color,
                              borderRadius: 4,
                            }}
                          />
                        </Box>
                      </Box>
                    );
                  })}
                </Box>
              )}
            </Box>
          </motion.div>
        </Grid>
      </Grid>

      {/* Bottom row */}
      <Grid container spacing={3}>
        {/* Needs attention */}
        <Grid item xs={12} md={5}>
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.4 }}
          >
            <Box
              sx={{
                bgcolor: "background.paper",
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
                p: 3,
                height: "100%",
              }}
            >
              <Box
                sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2.5 }}
              >
                <WarningAmberIcon sx={{ fontSize: 14, color: "#ff4455" }} />
                <Typography
                  sx={{
                    fontFamily: '"Space Mono",monospace',
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  Needs Attention
                </Typography>
                <Chip
                  label={`${stats?.needsAttention?.length ?? 0} repos`}
                  size="small"
                  sx={{
                    ml: "auto",
                    fontSize: 10,
                    height: 18,
                    bgcolor: "rgba(255,68,85,0.08)",
                    color: "#ff4455",
                    border: "1px solid rgba(255,68,85,0.2)",
                  }}
                />
              </Box>

              {!stats?.needsAttention?.length ? (
                <Box sx={{ textAlign: "center", py: 5 }}>
                  <Box
                    sx={{
                      width: 40,
                      height: 40,
                      borderRadius: "50%",
                      bgcolor: "rgba(0,255,136,0.08)",
                      border: "1px solid rgba(0,255,136,0.2)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      mx: "auto",
                      mb: 1.5,
                    }}
                  >
                    <TrendingUpIcon sx={{ fontSize: 20, color: "#00ff88" }} />
                  </Box>
                  <Typography
                    sx={{
                      fontSize: 13,
                      color: "#00ff88",
                      fontWeight: 600,
                      mb: 0.5,
                    }}
                  >
                    All repos healthy
                  </Typography>
                  <Typography sx={{ fontSize: 12, color: "text.disabled" }}>
                    No repositories below score 60
                  </Typography>
                </Box>
              ) : (
                <Box
                  sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}
                >
                  {stats.needsAttention.map((repo: any) => (
                    <Box
                      key={repo.id}
                      onClick={() =>
                        navigate(`/repositories/${repo.id}/overview`)
                      }
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 2,
                        p: 1.5,
                        borderRadius: 1.5,
                        cursor: "pointer",
                        border: "1px solid",
                        borderColor: "divider",
                        transition: "all .2s",
                        "&:hover": {
                          borderColor: "rgba(255,68,85,0.3)",
                          bgcolor: "rgba(255,68,85,0.04)",
                        },
                      }}
                    >
                      <Box sx={{ flex: 1, minWidth: 0 }}>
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
                          sx={{ fontSize: 11, color: "text.disabled", mt: 0.3 }}
                        >
                          {repo.totalIssues} issues ·{" "}
                          {repo.language || "Unknown"}
                        </Typography>
                      </Box>
                      <Box
                        sx={{
                          flexShrink: 0,
                          bgcolor: "rgba(255,68,85,0.1)",
                          border: "1px solid rgba(255,68,85,0.3)",
                          borderRadius: 1,
                          px: 1.2,
                          py: 0.5,
                        }}
                      >
                        <Typography
                          sx={{
                            fontFamily: '"Space Mono",monospace',
                            fontSize: 15,
                            fontWeight: 700,
                            color: "#ff4455",
                            lineHeight: 1,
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
        <Grid item xs={12} md={7}>
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.45 }}
          >
            <Box
              sx={{
                bgcolor: "background.paper",
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
                p: 3,
                height: "100%",
              }}
            >
              <Box
                sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2.5 }}
              >
                <TrendingUpIcon sx={{ fontSize: 14, color: "primary.main" }} />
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

              {!stats?.recentActivity?.length ? (
                <Box sx={{ textAlign: "center", py: 5 }}>
                  <Typography sx={{ fontSize: 13, color: "text.disabled" }}>
                    No analyses run yet
                  </Typography>
                </Box>
              ) : (
                <Box
                  sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}
                >
                  {stats.recentActivity.map((activity: any) => {
                    const color = healthColor(activity.healthScore);
                    return (
                      <Box
                        key={activity.id}
                        onClick={() =>
                          navigate(`/repositories/${activity.repoId}/overview`)
                        }
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          gap: 2,
                          p: 1.5,
                          borderRadius: 1.5,
                          cursor: "pointer",
                          border: "1px solid",
                          borderColor: "divider",
                          transition: "all .2s",
                          "&:hover": {
                            borderColor: "rgba(0,212,255,0.2)",
                            bgcolor: "rgba(0,212,255,0.03)",
                          },
                        }}
                      >
                        {/* Score badge */}
                        <Box
                          sx={{
                            flexShrink: 0,
                            width: 42,
                            height: 42,
                            borderRadius: 1.5,
                            bgcolor: `${color}18`,
                            border: `1px solid ${color}40`,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Typography
                            sx={{
                              fontFamily: '"Space Mono",monospace',
                              fontSize: 14,
                              fontWeight: 700,
                              color,
                              lineHeight: 1,
                            }}
                          >
                            {activity.healthScore ?? "—"}
                          </Typography>
                        </Box>

                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography
                            sx={{
                              fontSize: 13,
                              fontWeight: 600,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                              mb: 0.3,
                            }}
                          >
                            {activity.repoName}
                          </Typography>
                          <Typography
                            sx={{
                              fontSize: 11,
                              color: "text.disabled",
                              fontFamily: '"Space Mono",monospace',
                            }}
                          >
                            {activity.totalIssues} issues found
                          </Typography>
                        </Box>

                        <Box sx={{ flexShrink: 0, textAlign: "right" }}>
                          <Typography
                            sx={{ fontSize: 11, color: "text.disabled" }}
                          >
                            {timeAgo(activity.createdAt)}
                          </Typography>
                          {activity.critical > 0 && (
                            <Chip
                              label={`${activity.critical} critical`}
                              size="small"
                              sx={{
                                mt: 0.5,
                                fontSize: 9,
                                height: 16,
                                bgcolor: "rgba(255,68,85,0.1)",
                                color: "#ff4455",
                                border: "1px solid rgba(255,68,85,0.3)",
                              }}
                            />
                          )}
                        </Box>
                      </Box>
                    );
                  })}
                </Box>
              )}
            </Box>
          </motion.div>
        </Grid>
      </Grid>
    </Box>
  );
}
