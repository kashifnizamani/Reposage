import { Box, Typography, Button } from "@mui/material";
import { useOutletContext } from "react-router-dom";
import { motion } from "framer-motion";
import PlayArrowIcon from "@mui/icons-material/PlayArrowRounded";
import AnalysisSummaryCards from "../components/analysis/AnalysisSummaryCards";
import IssuesTable from "../components/analysis/IssuesTable";
import type { RepoDetail, AnalysisJob } from "../types";
import { useState } from "react";
import IssueDetailDrawer from "../components/analysis/IssueDetailDrawer";
import type { RepoIssue } from "../types";
import ScanEvidence from "../components/analysis/ScanEvidence";
import { downloadReport } from "../api";
import DiffCard from "../components/analysis/DiffCard";
import TriageCard from "../components/analysis/TriageCard";
import { getAnalysisDiff } from "../api/index.ts";
import { useQuery } from "@tanstack/react-query";

interface OutletContext {
  repo: RepoDetail | undefined;
  job: AnalysisJob | null;
  isStarting: boolean;
  handleAnalyze: () => void;
}

export default function RepoAnalysis() {
  const { repo, job, isStarting, handleAnalyze } =
    useOutletContext<OutletContext>();

  const isRunning =
    job && job.status !== "completed" && job.status !== "failed";
  const report = repo?.latestReport ?? null;
  // Store only the id, and always read the issue from the latest data, so the
  // drawer shows the current status after it is changed.
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const selectedIssue: RepoIssue | null =
    report?.issues.find((i) => i.id === selectedIssueId) ?? null;

  // Build summary shape from report for AnalysisSummaryCards
  const summary = report
    ? {
        totalIssues: report.totalIssues,
        bySeverity: {
          critical: report.critical,
          high: report.high,
          medium: report.medium,
          low: report.low,
        },
        byCategory: {
          security: report.securityCount,
          code_quality: report.codeQualityCount,
          secrets: report.secretsCount,
          duplication: report.duplicationCount,
        },
      }
    : null;

  const { data: diff } = useQuery({
    queryKey: ["repo-diff", repo?.id],
    queryFn: () => getAnalysisDiff(repo!.id),
    enabled: !!repo?.id && !!report,
    staleTime: 60_000,
  });

  if (report) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <ScanEvidence
          fullName={repo!.fullName}
          commitSha={report.commitSha}
          linesOfCode={report.linesOfCode}
          metadata={report.scanMetadata}
        />
        <Button
          onClick={() =>
            downloadReport(repo!.id, report.id).catch(() =>
              window.alert("Report download failed. Please retry."),
            )
          }
          sx={{ mb: 2 }}
        >
          Download report (JSON)
        </Button>
        {diff && <DiffCard diff={diff} />}
        {/* Result summary banner */}
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 3,
            mb: 4,
            p: 2.5,
            bgcolor: "background.paper",
            border: "1px solid",
            borderColor: "divider",
            borderRadius: 2,
            flexWrap: "wrap",
          }}
        >
          <Box sx={{ display: "flex", gap: 3 }}>
            <Box sx={{ textAlign: "center" }}>
              <Typography
                sx={{
                  fontFamily: '"Space Mono",monospace',
                  fontSize: 32,
                  fontWeight: 700,
                  lineHeight: 1,
                  color:
                    (repo?.healthScore ?? 0) >= 75
                      ? "#00ff88"
                      : (repo?.healthScore ?? 0) >= 50
                        ? "#ffb340"
                        : "#ff4455",
                }}
              >
                {repo?.healthScore ?? "—"}
              </Typography>
              <Typography
                sx={{
                  fontSize: 11,
                  color: "text.disabled",
                  letterSpacing: ".08em",
                  textTransform: "uppercase",
                }}
              >
                Health Score
              </Typography>
            </Box>
          </Box>
          <Box
            sx={{
              flex: 1,
              borderLeft: "1px solid",
              borderColor: "divider",
              pl: 3,
            }}
          >
            <Typography
              sx={{
                fontFamily: '"Space Mono",monospace',
                fontSize: 20,
                fontWeight: 700,
              }}
            >
              {report.totalIssues}
              <Typography
                component="span"
                sx={{
                  fontFamily: '"DM Sans",sans-serif',
                  fontSize: 13,
                  color: "text.secondary",
                  ml: 1,
                }}
              >
                total issues found
              </Typography>
            </Typography>
            <Typography sx={{ fontSize: 13, color: "text.disabled", mt: 0.3 }}>
              Analyzed {new Date(report.createdAt).toLocaleString()}
            </Typography>
          </Box>
        </Box>

        {summary && (
          <Box sx={{ mb: 4 }}>
            <AnalysisSummaryCards summary={summary} />
          </Box>
        )}

        {repo && (
          <TriageCard
            report={report}
            repoId={repo.id}
            healthScore={repo.healthScore}
          />
        )}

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
              (top {report.issues.length} by severity)
            </Typography>
          </Typography>
          <IssuesTable
            issues={report.issues}
            onIssueClick={(issue) => setSelectedIssueId(issue.id)}
          />
        </Box>

        {/* Render drawer inside the active report view */}
        <IssueDetailDrawer
          issue={selectedIssue}
          onClose={() => setSelectedIssueId(null)}
          repoId={repo?.id ?? ""}
        />
      </motion.div>
    );
  }

  // Running state — job in progress, no report yet
  if (isRunning || isStarting) return null;

  // Empty state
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
          No analysis results yet
        </Typography>
        <Typography sx={{ fontSize: 13, color: "text.disabled", mb: 3 }}>
          Click "Run Analysis" to scan this repository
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
