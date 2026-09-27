import { Box, Typography, Chip, Divider } from "@mui/material";
import { motion } from "framer-motion";
import TrendingUpIcon from "@mui/icons-material/TrendingUpRounded";
import TrendingDownIcon from "@mui/icons-material/TrendingDownRounded";
import AddCircleOutlineIcon from "@mui/icons-material/AddCircleOutlineRounded";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutlineRounded";

interface DiffData {
  scoreDelta: number | null;
  latestScore: number | null;
  previousScore: number | null;
  totalIssuesDelta: number;
  newIssuesCount: number;
  resolvedIssuesCount: number;
  newIssues: {
    id: string;
    title: string;
    severity: string;
    filePath: string;
    line: number | null;
  }[];
  resolvedIssues: {
    id: string;
    title: string;
    severity: string;
    filePath: string;
    line: number | null;
  }[];
  previousAnalyzedAt: string;
  latestAnalyzedAt: string;
}

const severityColor: Record<string, string> = {
  critical: "#ff4455",
  high: "#ff8c42",
  medium: "#ffb340",
  low: "#00bfff",
};

interface Props {
  diff: DiffData;
}

export default function DiffCard({ diff }: Props) {
  const scoreImproved = diff.scoreDelta !== null && diff.scoreDelta > 0;
  const scoreDeclined = diff.scoreDelta !== null && diff.scoreDelta < 0;
  const issuesImproved = diff.totalIssuesDelta < 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
    >
      <Box
        sx={{
          bgcolor: "background.paper",
          border: "1px solid",
          borderColor: scoreImproved
            ? "rgba(0,255,136,0.25)"
            : scoreDeclined
              ? "rgba(255,68,85,0.25)"
              : "divider",
          borderRadius: 2,
          p: 3,
          mb: 3,
        }}
      >
        {/* Header */}
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 3 }}>
          {scoreImproved ? (
            <TrendingUpIcon sx={{ fontSize: 16, color: "#00ff88" }} />
          ) : scoreDeclined ? (
            <TrendingDownIcon sx={{ fontSize: 16, color: "#ff4455" }} />
          ) : (
            <TrendingUpIcon sx={{ fontSize: 16, color: "text.disabled" }} />
          )}
          <Typography
            sx={{
              fontFamily: '"Space Mono",monospace',
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            What Changed
          </Typography>
          <Typography sx={{ fontSize: 11, color: "text.disabled", ml: "auto" }}>
            vs {new Date(diff.previousAnalyzedAt).toLocaleDateString()}
          </Typography>
        </Box>

        {/* Score and issues delta */}
        <Box sx={{ display: "flex", gap: 2, mb: 3, flexWrap: "wrap" }}>
          {/* Score delta */}
          <Box
            sx={{
              flex: 1,
              minWidth: 140,
              bgcolor: scoreImproved
                ? "rgba(0,255,136,0.06)"
                : scoreDeclined
                  ? "rgba(255,68,85,0.06)"
                  : "rgba(255,255,255,0.02)",
              border: "1px solid",
              borderColor: scoreImproved
                ? "rgba(0,255,136,0.15)"
                : scoreDeclined
                  ? "rgba(255,68,85,0.15)"
                  : "divider",
              borderRadius: 1.5,
              p: 2,
            }}
          >
            <Typography sx={{ fontSize: 11, color: "text.disabled", mb: 0.8 }}>
              Health Score
            </Typography>
            <Box sx={{ display: "flex", alignItems: "baseline", gap: 1 }}>
              <Typography
                sx={{
                  fontFamily: '"Space Mono",monospace',
                  fontSize: 26,
                  fontWeight: 700,
                  lineHeight: 1,
                  color: scoreImproved
                    ? "#00ff88"
                    : scoreDeclined
                      ? "#ff4455"
                      : "text.secondary",
                }}
              >
                {diff.scoreDelta !== null
                  ? `${diff.scoreDelta > 0 ? "+" : ""}${diff.scoreDelta}`
                  : "—"}
              </Typography>
              <Typography sx={{ fontSize: 12, color: "text.disabled" }}>
                {diff.previousScore} → {diff.latestScore}
              </Typography>
            </Box>
          </Box>

          {/* Issues delta */}
          <Box
            sx={{
              flex: 1,
              minWidth: 140,
              bgcolor: issuesImproved
                ? "rgba(0,255,136,0.06)"
                : "rgba(255,68,85,0.06)",
              border: "1px solid",
              borderColor: issuesImproved
                ? "rgba(0,255,136,0.15)"
                : "rgba(255,68,85,0.15)",
              borderRadius: 1.5,
              p: 2,
            }}
          >
            <Typography sx={{ fontSize: 11, color: "text.disabled", mb: 0.8 }}>
              Total Issues
            </Typography>
            <Box sx={{ display: "flex", alignItems: "baseline", gap: 1 }}>
              <Typography
                sx={{
                  fontFamily: '"Space Mono",monospace',
                  fontSize: 26,
                  fontWeight: 700,
                  lineHeight: 1,
                  color: issuesImproved ? "#00ff88" : "#ff4455",
                }}
              >
                {diff.totalIssuesDelta > 0
                  ? `+${diff.totalIssuesDelta}`
                  : diff.totalIssuesDelta}
              </Typography>
            </Box>
          </Box>

          {/* New issues */}
          <Box
            sx={{
              flex: 1,
              minWidth: 140,
              bgcolor: "rgba(255,68,85,0.04)",
              border: "1px solid rgba(255,68,85,0.12)",
              borderRadius: 1.5,
              p: 2,
            }}
          >
            <Typography sx={{ fontSize: 11, color: "text.disabled", mb: 0.8 }}>
              New Issues
            </Typography>
            <Typography
              sx={{
                fontFamily: '"Space Mono",monospace',
                fontSize: 26,
                fontWeight: 700,
                lineHeight: 1,
                color: diff.newIssuesCount > 0 ? "#ff4455" : "text.secondary",
              }}
            >
              {diff.newIssuesCount}
            </Typography>
          </Box>

          {/* Resolved issues */}
          <Box
            sx={{
              flex: 1,
              minWidth: 140,
              bgcolor: "rgba(0,255,136,0.04)",
              border: "1px solid rgba(0,255,136,0.12)",
              borderRadius: 1.5,
              p: 2,
            }}
          >
            <Typography sx={{ fontSize: 11, color: "text.disabled", mb: 0.8 }}>
              Resolved
            </Typography>
            <Typography
              sx={{
                fontFamily: '"Space Mono",monospace',
                fontSize: 26,
                fontWeight: 700,
                lineHeight: 1,
                color:
                  diff.resolvedIssuesCount > 0 ? "#00ff88" : "text.secondary",
              }}
            >
              {diff.resolvedIssuesCount}
            </Typography>
          </Box>
        </Box>

        {/* New issues list */}
        {diff.newIssues.length > 0 && (
          <Box sx={{ mb: 2.5 }}>
            <Box
              sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}
            >
              <AddCircleOutlineIcon sx={{ fontSize: 13, color: "#ff4455" }} />
              <Typography
                sx={{
                  fontFamily: '"Space Mono",monospace',
                  fontSize: 11,
                  color: "#ff4455",
                }}
              >
                New Issues
              </Typography>
            </Box>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
              {diff.newIssues.map((issue) => (
                <Box
                  key={issue.id}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1.5,
                    p: 1.2,
                    borderRadius: 1,
                    bgcolor: "rgba(255,68,85,0.04)",
                    border: "1px solid rgba(255,68,85,0.1)",
                  }}
                >
                  <Box
                    sx={{
                      width: 6,
                      height: 6,
                      borderRadius: "50%",
                      flexShrink: 0,
                      bgcolor: severityColor[issue.severity] ?? "#3d5570",
                    }}
                  />
                  <Typography
                    sx={{
                      fontSize: 12,
                      flex: 1,
                      minWidth: 0,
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
                      flexShrink: 0,
                    }}
                  >
                    {issue.filePath.split("/").pop()}
                    {issue.line ? `:${issue.line}` : ""}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Box>
        )}

        {/* Resolved issues list */}
        {diff.resolvedIssues.length > 0 && (
          <Box>
            <Box
              sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}
            >
              <CheckCircleOutlineIcon sx={{ fontSize: 13, color: "#00ff88" }} />
              <Typography
                sx={{
                  fontFamily: '"Space Mono",monospace',
                  fontSize: 11,
                  color: "#00ff88",
                }}
              >
                Resolved Issues
              </Typography>
            </Box>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
              {diff.resolvedIssues.map((issue) => (
                <Box
                  key={issue.id}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1.5,
                    p: 1.2,
                    borderRadius: 1,
                    bgcolor: "rgba(0,255,136,0.04)",
                    border: "1px solid rgba(0,255,136,0.1)",
                  }}
                >
                  <Box
                    sx={{
                      width: 6,
                      height: 6,
                      borderRadius: "50%",
                      flexShrink: 0,
                      bgcolor: severityColor[issue.severity] ?? "#3d5570",
                    }}
                  />
                  <Typography
                    sx={{
                      fontSize: 12,
                      flex: 1,
                      minWidth: 0,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      textDecoration: "line-through",
                      color: "text.disabled",
                    }}
                  >
                    {issue.title}
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: 11,
                      color: "text.disabled",
                      fontFamily: '"Space Mono",monospace',
                      flexShrink: 0,
                    }}
                  >
                    {issue.filePath.split("/").pop()}
                    {issue.line ? `:${issue.line}` : ""}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Box>
        )}
      </Box>
    </motion.div>
  );
}
