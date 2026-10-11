import {
  Box,
  Typography,
  Button,
  Chip,
  Skeleton,
  Tabs,
  Tab,
  Alert,
} from "@mui/material";
import { useParams, useNavigate, useLocation, Outlet } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import PlayArrowIcon from "@mui/icons-material/PlayArrowRounded";
import ArrowBackIcon from "@mui/icons-material/ArrowBackRounded";
import StarIcon from "@mui/icons-material/StarRounded";
import ForkIcon from "@mui/icons-material/CallSplitRounded";
import { getRepoDetail } from "../api";
import { useAuthAnalysis } from "../hooks/useAnalysisJob";
import HealthRing from "../components/common/HealthRing";
import JobStatusBar from "../components/analysis/JobStatusBar";
import type { RepoDetail as RepoDetailType } from "../types";

export default function RepoDetail() {
  const { repoId } = useParams<{ repoId: string }>();
  const navigate = useNavigate();
  const location = useLocation();

  const {
    data: repo,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["repo", repoId],
    queryFn: () => getRepoDetail(repoId!),
    enabled: !!repoId,
    // Poll while AI summary is still generating
    refetchInterval: (query) => {
      const status = query.state.data?.latestReport?.aiStatus;
      if (
        status === "pending" ||
        query.state.data?.latestReport?.embeddingStatus === "pending"
      )
        return 3000;
      // Batch 4: follow a running AI verification
      if (query.state.data?.latestReport?.triageStatus === "running")
        return 4000;
      return false;
    },
  });

  const { start, isStarting, job, reset, startError, pollError } =
    useAuthAnalysis(repoId!);

  const handleAnalyze = () => {
    if (!repo) return;
    const [owner, name] = repo.fullName.split("/");
    reset();
    start({ owner, repo: name });
  };

  const isRunning =
    job && job.status !== "completed" && job.status !== "failed";
  const currentTab = (() => {
    if (location.pathname.endsWith("analysis")) return "analysis";
    if (location.pathname.endsWith("summary")) return "summary";
    if (location.pathname.endsWith("chat")) return "chat";
    if (location.pathname.endsWith("history")) return "history";
    return "overview";
  })();

  const handleTabChange = (_: React.SyntheticEvent, value: string) => {
    navigate(`/repositories/${repoId}/${value}`);
  };

  if (error) {
    return (
      <Box sx={{ p: 4 }}>
        <Alert severity="error">Failed to load repository.</Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 3, md: 4 } }}>
      {/* Back */}
      <motion.div
        initial={{ opacity: 0, x: -8 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.3 }}
      >
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate("/dashboard")}
          sx={{
            color: "text.secondary",
            mb: 3,
            "&:hover": { color: "text.primary" },
          }}
        >
          Dashboard
        </Button>
      </motion.div>

      {/* Repo header */}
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
            gap: 3,
            mb: 3,
            flexWrap: "wrap",
          }}
        >
          <Box
            sx={{
              display: "flex",
              gap: 3,
              alignItems: "flex-start",
              flex: 1,
              minWidth: 0,
            }}
          >
            {isLoading ? (
              <Skeleton
                variant="circular"
                width={140}
                height={140}
                sx={{ bgcolor: "#1e2d3d" }}
              />
            ) : (
              <HealthRing
                score={repo?.healthScore ?? null}
                grade={undefined}
                size={140}
              />
            )}
            <Box sx={{ flex: 1, minWidth: 0, pt: 0.5 }}>
              {isLoading ? (
                <>
                  <Skeleton
                    width={200}
                    height={28}
                    sx={{ bgcolor: "#1e2d3d", mb: 1 }}
                  />
                  <Skeleton
                    width={280}
                    height={18}
                    sx={{ bgcolor: "#1e2d3d" }}
                  />
                </>
              ) : (
                <>
                  <Typography
                    sx={{
                      fontFamily: '"Space Mono",monospace',
                      fontSize: 22,
                      fontWeight: 700,
                      mb: 0.5,
                    }}
                  >
                    {repo?.name}
                  </Typography>
                  <Typography
                    sx={{ fontSize: 13, color: "text.secondary", mb: 1.5 }}
                  >
                    {repo?.fullName}
                  </Typography>
                  <Box
                    sx={{
                      display: "flex",
                      gap: 1.5,
                      flexWrap: "wrap",
                      alignItems: "center",
                    }}
                  >
                    {repo?.language && (
                      <Chip
                        label={repo.language}
                        size="small"
                        sx={{
                          bgcolor: "rgba(0,212,255,0.08)",
                          color: "primary.main",
                          border: "1px solid rgba(0,212,255,0.2)",
                          fontFamily: '"Space Mono",monospace',
                          fontSize: 10,
                        }}
                      />
                    )}
                    <Box
                      sx={{ display: "flex", alignItems: "center", gap: 0.5 }}
                    >
                      <StarIcon sx={{ fontSize: 14, color: "#ffb340" }} />
                      <Typography
                        sx={{
                          fontFamily: '"Space Mono",monospace',
                          fontSize: 12,
                          color: "text.secondary",
                        }}
                      >
                        {repo?.stars?.toLocaleString()}
                      </Typography>
                    </Box>
                    <Box
                      sx={{ display: "flex", alignItems: "center", gap: 0.5 }}
                    >
                      <ForkIcon sx={{ fontSize: 14, color: "text.disabled" }} />
                      <Typography
                        sx={{
                          fontFamily: '"Space Mono",monospace',
                          fontSize: 12,
                          color: "text.secondary",
                        }}
                      >
                        {repo?.forks?.toLocaleString()}
                      </Typography>
                    </Box>
                    {repo?.lastAnalyzed && (
                      <Typography sx={{ fontSize: 12, color: "text.disabled" }}>
                        Last analyzed:{" "}
                        {new Date(repo.lastAnalyzed).toLocaleDateString()}
                      </Typography>
                    )}
                  </Box>
                </>
              )}
            </Box>
          </Box>

          <Button
            variant="contained"
            startIcon={<PlayArrowIcon />}
            onClick={handleAnalyze}
            disabled={isLoading || isStarting || !!isRunning}
            sx={{ flexShrink: 0, px: 3, py: 1.4, fontSize: 14 }}
          >
            {isStarting || isRunning ? "Running…" : "Run Analysis"}
          </Button>
        </Box>
      </motion.div>

      {startError && (
        <Alert severity="error">
          Could not start analysis. The analyzer may be busy; please retry.
        </Alert>
      )}
      {pollError && (
        <Alert severity="error">
          Could not load job progress. Please retry or refresh.
        </Alert>
      )}
      {/* Job progress bar */}
      <JobStatusBar job={job} isStarting={isStarting} />

      {/* Tabs */}
      <Tabs
        value={currentTab}
        onChange={handleTabChange}
        sx={{
          mb: 3,
          borderBottom: "1px solid",
          borderColor: "divider",
          minHeight: 40,
          "& .MuiTab-root": {
            fontFamily: '"Space Mono",monospace',
            fontSize: 11,
            textTransform: "none",
            minWidth: 80,
            minHeight: 40,
            py: 1,
          },
        }}
      >
        <Tab label="Overview" value="overview" />
        <Tab label="Analysis" value="analysis" />
        <Tab label="AI Summary" value="summary" />
        <Tab label="Chat" value="chat" />
        <Tab label="History" value="history" />
      </Tabs>

      {/* Tab content */}
      <Outlet context={{ repo, job, isStarting, handleAnalyze }} />
    </Box>
  );
}
