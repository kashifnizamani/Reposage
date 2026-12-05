import { useState } from "react";
import {
  Box,
  Typography,
  TextField,
  Button,
  Container,
  InputAdornment,
  Alert,
} from "@mui/material";
import GitHubIcon from "@mui/icons-material/GitHub";
import SearchIcon from "@mui/icons-material/SearchRounded";
import ArrowIcon from "@mui/icons-material/ArrowForwardRounded";
import { motion, AnimatePresence } from "framer-motion";
import { useGuestAnalysis } from "../hooks/useAnalysisJob";
import JobStatusBar from "../components/analysis/JobStatusBar";
import AnalysisSummaryCards from "../components/analysis/AnalysisSummaryCards";
import IssuesTable from "../components/analysis/IssuesTable";
import IssueDetailDrawer from "../components/analysis/IssueDetailDrawer";
import ScanEvidence from "../components/analysis/ScanEvidence";
import type { RepoIssue } from "../types";
import HealthRing from "../components/common/HealthRing";

const BACKEND_URL = "/api";

export default function Landing() {
  const [url, setUrl] = useState("");
  const [selectedIssue, setSelectedIssue] = useState<RepoIssue | null>(null);
  const { start, isStarting, startError, pollError, job, reset } =
    useGuestAnalysis();

  const handleAnalyze = () => {
    if (!url.trim()) return;
    setSelectedIssue(null);
    reset();
    start(url.trim());
  };

  const result = job?.status === "completed" ? job.result : null;

  return (
    <Box
      sx={{
        minHeight: "100vh",
        bgcolor: "background.default",
        background:
          "radial-gradient(ellipse at 20% 0%, rgba(0,212,255,0.06) 0%, transparent 60%), radial-gradient(ellipse at 80% 100%, rgba(168,85,247,0.05) 0%, transparent 60%), #080c10",
      }}
    >
      <IssueDetailDrawer
        issue={selectedIssue}
        onClose={() => setSelectedIssue(null)}
        repoId=""
      />
      {pollError && (
        <Alert severity="error">Could not load analysis progress.</Alert>
      )}
      {/* Nav */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          px: { xs: 3, md: 6 },
          py: 2.5,
          borderBottom: "1px solid",
          borderColor: "divider",
          position: "sticky",
          top: 0,
          zIndex: 10,
          bgcolor: "rgba(8,12,16,0.85)",
          backdropFilter: "blur(12px)",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.2 }}>
          <Box
            sx={{
              width: 30,
              height: 30,
              background: "linear-gradient(135deg, #00d4ff, #a855f7)",
              borderRadius: "8px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: '"Space Mono",monospace',
              fontSize: 12,
              fontWeight: 700,
              color: "#000",
            }}
          >
            RS
          </Box>
          <Typography
            sx={{
              fontFamily: '"Space Mono",monospace',
              fontWeight: 700,
              fontSize: 14,
            }}
          >
            RepoSage
          </Typography>
        </Box>

        <Button
          variant="contained"
          startIcon={<GitHubIcon />}
          href={`${BACKEND_URL}/auth/github`}
          sx={{ borderRadius: "8px", px: 2.5, py: 0.9, fontSize: 13 }}
        >
          Login with GitHub
        </Button>
      </Box>

      <Container maxWidth="lg" sx={{ pt: { xs: 8, md: 12 }, pb: 10 }}>
        {/* Hero */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <Box sx={{ textAlign: "center", mb: 8 }}>
            <Box
              sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: 0.8,
                bgcolor: "rgba(0,212,255,0.08)",
                border: "1px solid rgba(0,212,255,0.2)",
                borderRadius: "20px",
                px: 2,
                py: 0.6,
                mb: 3,
              }}
            >
              <Box
                sx={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  bgcolor: "#00ff88",
                  animation: "pulse 2s infinite",
                }}
              />
              <Typography
                sx={{
                  fontFamily: '"Space Mono",monospace',
                  fontSize: 11,
                  color: "primary.main",
                  letterSpacing: ".08em",
                }}
              >
                AI-POWERED REPOSITORY ANALYSIS
              </Typography>
            </Box>

            <Typography
              variant="h2"
              sx={{
                fontSize: { xs: 36, md: 52 },
                fontWeight: 700,
                lineHeight: 1.1,
                mb: 2,
                background:
                  "linear-gradient(135deg, #e2eaf4 30%, #00d4ff 100%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
            >
              Repository Health
              <br />
              Intelligence
            </Typography>

            <Typography
              sx={{
                fontSize: 17,
                color: "text.secondary",
                maxWidth: 540,
                mx: "auto",
                mb: 5,
                lineHeight: 1.7,
              }}
            >
              Analyze any public GitHub repository instantly. ESLint, Ruff,
              Semgrep, Gitleaks, and JSCPD — all in parallel, results in
              seconds.
            </Typography>

            {/* URL input */}
            <Box
              sx={{
                display: "flex",
                gap: 1.5,
                maxWidth: 600,
                mx: "auto",
                mb: 2,
              }}
            >
              <TextField
                fullWidth
                placeholder="https://github.com/owner/repository"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAnalyze()}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon
                        sx={{ color: "text.disabled", fontSize: 18 }}
                      />
                    </InputAdornment>
                  ),
                  sx: {
                    bgcolor: "background.paper",
                    fontFamily: '"Space Mono",monospace',
                    fontSize: 13,
                    "& input": { py: 1.5 },
                  },
                }}
              />
              <Button
                variant="contained"
                onClick={handleAnalyze}
                disabled={
                  isStarting ||
                  (!!job &&
                    job.status !== "completed" &&
                    job.status !== "failed")
                }
                endIcon={<ArrowIcon />}
                sx={{ whiteSpace: "nowrap", px: 3, py: 1.5 }}
              >
                {isStarting ? "Starting…" : "Analyze"}
              </Button>
            </Box>

            <Typography sx={{ fontSize: 12, color: "text.disabled" }}>
              No login required — temporary results expire after one hour
            </Typography>
          </Box>
        </motion.div>

        {/* Job progress + results */}
        <AnimatePresence>
          {(isStarting || job) && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <JobStatusBar job={job} isStarting={isStarting} />

              {startError && (
                <Alert severity="error" sx={{ mb: 3 }}>
                  {(startError as any)?.response?.data?.message ??
                    "Failed to start analysis. Check the URL and try again."}
                </Alert>
              )}

              {result && (
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5 }}
                >
                  {/* Result header */}
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      mb: 3,
                      p: 3,
                      bgcolor: "background.paper",
                      border: "1px solid",
                      borderColor: "divider",
                      borderRadius: 2,
                    }}
                  >
                    <Box sx={{ display: "flex", alignItems: "center", gap: 3 }}>
                      <HealthRing
                        score={result.health.score}
                        grade={result.health.grade}
                        size={120}
                      />
                      <Box>
                        <Typography
                          sx={{
                            fontFamily: '"Space Mono",monospace',
                            fontSize: 18,
                            fontWeight: 700,
                            mb: 0.5,
                          }}
                        >
                          {result.repository}
                        </Typography>
                        <Typography
                          sx={{ fontSize: 13, color: "text.secondary", mb: 1 }}
                        >
                          Analyzed{" "}
                          {new Date(result.analyzedAt).toLocaleString()}
                        </Typography>
                        <Typography
                          sx={{
                            fontFamily: '"Space Mono",monospace',
                            fontSize: 22,
                            fontWeight: 700,
                            color: "text.primary",
                          }}
                        >
                          {result.summary.totalIssues}
                          <Typography
                            component="span"
                            sx={{
                              fontSize: 13,
                              color: "text.secondary",
                              fontFamily: '"DM Sans",sans-serif',
                              ml: 1,
                            }}
                          >
                            total issues found
                          </Typography>
                        </Typography>
                      </Box>
                    </Box>

                    <Button
                      variant="outlined"
                      onClick={reset}
                      sx={{ flexShrink: 0 }}
                    >
                      New Analysis
                    </Button>
                  </Box>

                  {/* Summary breakdown */}
                  <Box sx={{ mb: 4 }}>
                    <ScanEvidence
                      fullName={result.repository}
                      commitSha={result.commitSha}
                      linesOfCode={result.linesOfCode}
                      metadata={result.scanMetadata}
                    />
                    <AnalysisSummaryCards summary={result.summary} />
                  </Box>

                  {/* Issues table */}
                  <Box
                    sx={{
                      bgcolor: "background.paper",
                      border: "1px solid",
                      borderColor: "divider",
                      borderRadius: 2,
                      p: 2.5,
                    }}
                  >
                    <Typography
                      sx={{
                        fontFamily: '"Space Mono",monospace',
                        fontSize: 13,
                        fontWeight: 700,
                        mb: 2,
                      }}
                    >
                      Issues
                      <Typography
                        component="span"
                        sx={{
                          fontFamily: '"DM Sans",sans-serif',
                          fontSize: 12,
                          color: "text.secondary",
                          ml: 1,
                        }}
                      >
                        (top {result.issues.length} by severity)
                      </Typography>
                    </Typography>
                    <IssuesTable
                      issues={result.issues.map((issue) => ({
                        ...issue,
                        line: issue.line ?? null,
                        column: issue.column ?? null,
                        endLine: issue.endLine ?? null,
                        relatedFile: issue.relatedFile ?? null,
                        ruleId: issue.ruleId ?? null,
                        status: "open" as const,
                        statusNote: null,
                        statusUpdatedAt: null,
                      }))}
                      onIssueClick={setSelectedIssue}
                    />
                  </Box>
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Feature pills — only shown before analysis */}
        {!job && !isStarting && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
          >
            <Box
              sx={{
                display: "flex",
                justifyContent: "center",
                gap: 2,
                flexWrap: "wrap",
                mt: 2,
              }}
            >
              {[
                { label: "ESLint", desc: "Code quality", color: "#00d4ff" },
                {
                  label: "Ruff",
                  desc: "Python linting",
                  color: "#34d399",
                },
                {
                  label: "Semgrep",
                  desc: "Security scanning",
                  color: "#ff4455",
                },
                {
                  label: "Gitleaks",
                  desc: "Secret detection",
                  color: "#a855f7",
                },
                {
                  label: "JSCPD",
                  desc: "Duplication analysis",
                  color: "#ffb340",
                },
              ].map((f) => (
                <Box
                  key={f.label}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    bgcolor: "background.paper",
                    border: "1px solid",
                    borderColor: "divider",
                    borderRadius: 2,
                    px: 2,
                    py: 1.2,
                  }}
                >
                  <Box
                    sx={{
                      width: 6,
                      height: 6,
                      borderRadius: "50%",
                      bgcolor: f.color,
                    }}
                  />
                  <Typography
                    sx={{
                      fontFamily: '"Space Mono",monospace',
                      fontSize: 12,
                      color: f.color,
                    }}
                  >
                    {f.label}
                  </Typography>
                  <Typography sx={{ fontSize: 12, color: "text.disabled" }}>
                    {f.desc}
                  </Typography>
                </Box>
              ))}
            </Box>
          </motion.div>
        )}
      </Container>

      <style>{`@keyframes pulse { 0%,100%{opacity:1;box-shadow:0 0 0 0 rgba(0,255,136,0.4)} 50%{opacity:.7;box-shadow:0 0 0 6px rgba(0,255,136,0)} }`}</style>
    </Box>
  );
}
