import {
  Box,
  Typography,
  Grid,
  CircularProgress,
  Alert,
  Chip,
  Button,
} from "@mui/material";
import { useOutletContext } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts";
import { getAnalysisDiff, getRepoHistory } from "../api";
import type { RepoDetail, AnalysisJob } from "../types";
import PlayArrowIcon from "@mui/icons-material/PlayArrowRounded";
import DiffCard from "../components/analysis/DiffCard";

interface OutletContext {
  repo: RepoDetail | undefined;
  job: AnalysisJob | null;
  isStarting: boolean;
  handleAnalyze: () => void;
}

function healthColor(score: number | null): string {
  if (score === null) return "#3d5570";
  if (score >= 75) return "#00ff88";
  if (score >= 50) return "#ffb340";
  return "#ff4455";
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

const CustomTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  const data = payload[0]?.payload;
  return (
    <Box
      sx={{
        bgcolor: "#0d1219",
        border: "1px solid #1e2d3d",
        borderRadius: 1.5,
        p: 1.5,
        minWidth: 160,
      }}
    >
      <Typography
        sx={{
          fontFamily: '"Space Mono",monospace',
          fontSize: 10,
          color: "text.disabled",
          mb: 1,
        }}
      >
        {data?.fullDate}
      </Typography>
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          gap: 3,
          mb: 0.5,
        }}
      >
        <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
          Health Score
        </Typography>
        <Typography
          sx={{
            fontFamily: '"Space Mono",monospace',
            fontSize: 12,
            color: healthColor(data?.healthScore),
            fontWeight: 700,
          }}
        >
          {data?.healthScore ?? "—"}
        </Typography>
      </Box>
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 3 }}>
        <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
          Issues
        </Typography>
        <Typography
          sx={{
            fontFamily: '"Space Mono",monospace',
            fontSize: 12,
            color: "text.primary",
            fontWeight: 700,
          }}
        >
          {data?.totalIssues}
        </Typography>
      </Box>
    </Box>
  );
};

export default function RepoHistory() {
  const { repo, handleAnalyze } = useOutletContext<OutletContext>();
  const repoId = repo?.id;

  const {
    data: history,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["repo-history", repoId],
    queryFn: () => getRepoHistory(repoId!),
    enabled: !!repoId,
  });

  const { data: diff } = useQuery({
    queryKey: ["repo-diff", repoId],
    queryFn: () => getAnalysisDiff(repoId!),
    enabled: !!repoId,
    staleTime: 60_000,
  });

  if (isLoading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 10 }}>
        <CircularProgress size={28} sx={{ color: "primary.main" }} />
      </Box>
    );
  }

  if (error) {
    return <Alert severity="error">Failed to load history.</Alert>;
  }

  if (!history || history.length === 0) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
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
          <Typography
            sx={{
              fontFamily: '"Space Mono",monospace',
              fontSize: 14,
              color: "text.secondary",
              mb: 1,
            }}
          >
            No history yet
          </Typography>
          <Typography sx={{ fontSize: 13, color: "text.disabled", mb: 3 }}>
            Run an analysis to start tracking this repository's health over time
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

  const chartData = history.map((h: any) => ({
    date: formatDate(h.createdAt),
    fullDate: new Date(h.createdAt).toLocaleString(),
    healthScore: h.healthScore,
    totalIssues: h.totalIssues,
    critical: h.critical,
    high: h.high,
    medium: h.medium,
    low: h.low,
  }));

  const latest = history[history.length - 1];
  const previous = history.length > 1 ? history[history.length - 2] : null;
  const scoreDelta =
    previous && latest.healthScore !== null && previous.healthScore !== null
      ? latest.healthScore - previous.healthScore
      : null;
  const issuesDelta = previous
    ? latest.totalIssues - previous.totalIssues
    : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
        {/* Delta summary */}
        {history.length > 1 && (
          <Grid container spacing={2}>
            {[
              {
                label: "Health Score Change",
                value:
                  scoreDelta !== null
                    ? `${scoreDelta > 0 ? "+" : ""}${scoreDelta}`
                    : "—",
                sub: "vs previous analysis",
                color:
                  scoreDelta === null
                    ? "#3d5570"
                    : scoreDelta > 0
                      ? "#00ff88"
                      : scoreDelta < 0
                        ? "#ff4455"
                        : "#3d5570",
              },
              {
                label: "Issues Change",
                value:
                  issuesDelta !== null
                    ? `${issuesDelta > 0 ? "+" : ""}${issuesDelta}`
                    : "—",
                sub: `${latest.totalIssues} total now`,
                color:
                  issuesDelta === null
                    ? "#3d5570"
                    : issuesDelta < 0
                      ? "#00ff88"
                      : issuesDelta > 0
                        ? "#ff4455"
                        : "#3d5570",
              },
              {
                label: "Total Analyses",
                value: history.length,
                sub: "runs recorded",
                color: "#00d4ff",
              },
              {
                label: "Current Score",
                value: latest.healthScore ?? "—",
                sub: `Grade ${latest.grade ?? "—"}`,
                color: healthColor(latest.healthScore),
              },
            ].map((stat, i) => (
              <Grid item xs={6} md={3} key={stat.label}>
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.07 }}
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
                    <Typography
                      sx={{
                        fontFamily: '"Space Mono",monospace',
                        fontSize: 28,
                        fontWeight: 700,
                        color: stat.color,
                        lineHeight: 1,
                      }}
                    >
                      {stat.value}
                    </Typography>
                    <Typography
                      sx={{
                        fontSize: 12,
                        color: "text.primary",
                        fontWeight: 500,
                        mt: 0.8,
                        mb: 0.2,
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
        )}

        {/* Diff card */}
        {diff && <DiffCard diff={diff} />}

        {/* Health score trend */}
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
              fontSize: 12,
              fontWeight: 700,
              mb: 0.5,
            }}
          >
            Health Score Over Time
          </Typography>
          <Typography sx={{ fontSize: 12, color: "text.disabled", mb: 3 }}>
            Track how your repository health evolves across analyses
          </Typography>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart
              data={chartData}
              margin={{ top: 5, right: 10, left: -20, bottom: 0 }}
            >
              <defs>
                <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#00d4ff" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#00d4ff" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                stroke="#1e2d3d"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="date"
                tick={{
                  fill: "#3d5570",
                  fontSize: 11,
                  fontFamily: '"Space Mono",monospace',
                }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{
                  fill: "#3d5570",
                  fontSize: 11,
                  fontFamily: '"Space Mono",monospace',
                }}
                axisLine={false}
                tickLine={false}
              />
              <ReferenceLine y={75} stroke="#00ff8840" strokeDasharray="4 4" />
              <ReferenceLine y={50} stroke="#ffb34040" strokeDasharray="4 4" />
              <Tooltip content={<CustomTooltip />} />
              <Area
                type="monotone"
                dataKey="healthScore"
                stroke="#00d4ff"
                strokeWidth={2.5}
                fill="url(#scoreGrad)"
                dot={{ fill: "#00d4ff", strokeWidth: 0, r: 4 }}
                activeDot={{
                  r: 6,
                  fill: "#00d4ff",
                  strokeWidth: 2,
                  stroke: "#0d1219",
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
          <Box
            sx={{ display: "flex", gap: 3, justifyContent: "center", mt: 1 }}
          >
            {[
              { color: "#00ff8840", label: "Healthy (≥75)" },
              { color: "#ffb34040", label: "Fair (≥50)" },
            ].map((ref) => (
              <Box
                key={ref.label}
                sx={{ display: "flex", alignItems: "center", gap: 0.8 }}
              >
                <Box sx={{ width: 20, height: 1.5, bgcolor: ref.color }} />
                <Typography sx={{ fontSize: 10, color: "text.disabled" }}>
                  {ref.label}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>

        {/* Issues trend */}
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
              fontSize: 12,
              fontWeight: 700,
              mb: 0.5,
            }}
          >
            Issues Over Time
          </Typography>
          <Typography sx={{ fontSize: 12, color: "text.disabled", mb: 3 }}>
            Total issues found per analysis run
          </Typography>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart
              data={chartData}
              margin={{ top: 5, right: 10, left: -20, bottom: 0 }}
            >
              <defs>
                <linearGradient id="issueGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ff4455" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#ff4455" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                stroke="#1e2d3d"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="date"
                tick={{
                  fill: "#3d5570",
                  fontSize: 11,
                  fontFamily: '"Space Mono",monospace',
                }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{
                  fill: "#3d5570",
                  fontSize: 11,
                  fontFamily: '"Space Mono",monospace',
                }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<CustomTooltip />} />
              <Area
                type="monotone"
                dataKey="totalIssues"
                stroke="#ff4455"
                strokeWidth={2.5}
                fill="url(#issueGrad)"
                dot={{ fill: "#ff4455", strokeWidth: 0, r: 4 }}
                activeDot={{
                  r: 6,
                  fill: "#ff4455",
                  strokeWidth: 2,
                  stroke: "#0d1219",
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </Box>

        {/* Analysis runs table */}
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
              fontSize: 12,
              fontWeight: 700,
              mb: 2.5,
            }}
          >
            All Analysis Runs
          </Typography>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
            {[...history].reverse().map((run: any, i: number) => {
              const isLatest = i === 0;
              const color = healthColor(run.healthScore);
              return (
                <Box
                  key={run.id}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 2,
                    p: 2,
                    borderRadius: 1.5,
                    border: "1px solid",
                    borderColor: isLatest ? "rgba(0,212,255,0.2)" : "divider",
                    bgcolor: isLatest ? "rgba(0,212,255,0.03)" : "transparent",
                  }}
                >
                  {/* Score badge */}
                  <Box
                    sx={{
                      flexShrink: 0,
                      width: 48,
                      height: 48,
                      borderRadius: 1.5,
                      bgcolor: `${color}18`,
                      border: `1px solid ${color}40`,
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Typography
                      sx={{
                        fontFamily: '"Space Mono",monospace',
                        fontSize: 15,
                        fontWeight: 700,
                        color,
                        lineHeight: 1,
                      }}
                    >
                      {run.healthScore ?? "—"}
                    </Typography>
                    <Typography
                      sx={{
                        fontSize: 8,
                        color,
                        textTransform: "uppercase",
                        letterSpacing: ".06em",
                      }}
                    >
                      {run.grade ?? ""}
                    </Typography>
                  </Box>

                  {/* Info */}
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        mb: 0.5,
                      }}
                    >
                      <Typography sx={{ fontSize: 13, fontWeight: 600 }}>
                        {new Date(run.createdAt).toLocaleString()}
                      </Typography>
                      {isLatest && (
                        <Chip
                          label="Latest"
                          size="small"
                          sx={{
                            fontSize: 9,
                            height: 16,
                            bgcolor: "rgba(0,212,255,0.1)",
                            color: "primary.main",
                            border: "1px solid rgba(0,212,255,0.3)",
                          }}
                        />
                      )}
                    </Box>
                    <Typography
                      sx={{
                        fontSize: 11,
                        color: "text.disabled",
                        fontFamily: '"Space Mono",monospace',
                      }}
                    >
                      {run.totalIssues} issues · {run.critical} critical ·{" "}
                      {run.high} high · {run.medium} medium · {run.low} low
                    </Typography>
                  </Box>

                  {/* Category breakdown */}
                  <Box sx={{ display: "flex", gap: 2, flexShrink: 0 }}>
                    {[
                      {
                        label: "Sec",
                        count: run.securityCount,
                        color: "#ff4455",
                      },
                      {
                        label: "QA",
                        count: run.codeQualityCount,
                        color: "#00d4ff",
                      },
                      {
                        label: "Dup",
                        count: run.duplicationCount,
                        color: "#a855f7",
                      },
                    ].map((cat) => (
                      <Box key={cat.label} sx={{ textAlign: "center" }}>
                        <Typography
                          sx={{
                            fontFamily: '"Space Mono",monospace',
                            fontSize: 12,
                            fontWeight: 700,
                            color: cat.color,
                          }}
                        >
                          {cat.count}
                        </Typography>
                        <Typography
                          sx={{ fontSize: 9, color: "text.disabled" }}
                        >
                          {cat.label}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                </Box>
              );
            })}
          </Box>
        </Box>
      </Box>
    </motion.div>
  );
}
