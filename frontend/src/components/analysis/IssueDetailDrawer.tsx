import {
  Drawer,
  Box,
  Typography,
  Chip,
  IconButton,
  Divider,
  Tooltip,
  Select,
  MenuItem,
  TextField,
  Button,
  FormControl,
  InputLabel,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateIssueStatus } from "../../api";
import { describeApiError } from "../../api/errors";
import type { RepoIssue } from "../../types";
import CodeSnippet from "../common/CodeSnippet";
import FixSuggestionPanel from "./FixSuggestionPanel";
import { VERDICT_STYLE } from "./TriageCard";

interface Props {
  issue: RepoIssue | null;
  onClose: () => void;
  repoId: string;
}

const severityColor: Record<string, string> = {
  critical: "#ff4455",
  high: "#ff8c42",
  medium: "#ffb340",
  low: "#00bfff",
};

const categoryLabel: Record<string, string> = {
  security: "Security",
  code_quality: "Code Quality",
  secrets: "Secrets",
  duplication: "Duplication",
};

const statusConfig: Record<
  string,
  { label: string; color: string; bg: string; border: string }
> = {
  open: {
    label: "Open",
    color: "#7a9ab8",
    bg: "rgba(122,154,184,0.08)",
    border: "rgba(122,154,184,0.2)",
  },
  acknowledged: {
    label: "Acknowledged",
    color: "#ffb340",
    bg: "rgba(255,179,64,0.08)",
    border: "rgba(255,179,64,0.2)",
  },
  wont_fix: {
    label: "Won't Fix",
    color: "#a855f7",
    bg: "rgba(168,85,247,0.08)",
    border: "rgba(168,85,247,0.2)",
  },
  fixed: {
    label: "Fixed",
    color: "#00ff88",
    bg: "rgba(0,255,136,0.08)",
    border: "rgba(0,255,136,0.2)",
  },
};

export default function IssueDetailDrawer({ issue, onClose, repoId }: Props) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState(issue?.status ?? "open");
  const [note, setNote] = useState(issue?.statusNote ?? "");
  const [statusChanged, setStatusChanged] = useState(false);

  // Keep the form in sync with the issue being shown: a different issue was
  // opened, or the same issue was refreshed after saving.
  useEffect(() => {
    setStatus(issue?.status ?? "open");
    setNote(issue?.statusNote ?? "");
    setStatusChanged(false);
  }, [issue?.id, issue?.status, issue?.statusNote]);

  const currentStatus = issue?.status ?? "open";
  const currentNote = issue?.statusNote ?? "";

  const mutation = useMutation({
    mutationFn: () => updateIssueStatus(issue!.id, status, note || undefined),
    onSuccess: (updated: any) => {
      setStatusChanged(false);
      // Show the new status in the issue table immediately…
      queryClient.setQueryData(["repo", repoId], (old: any) => {
        if (!old?.latestReport?.issues) return old;
        return {
          ...old,
          latestReport: {
            ...old.latestReport,
            issues: old.latestReport.issues.map((i: RepoIssue) =>
              i.id === issue!.id
                ? {
                    ...i,
                    status,
                    statusNote: note || null,
                    statusUpdatedAt:
                      updated?.statusUpdatedAt ?? new Date().toISOString(),
                  }
                : i,
            ),
          },
        };
      });
      // …then reload from the server to be sure everything matches
      queryClient.invalidateQueries({ queryKey: ["repo", repoId] });
      queryClient.invalidateQueries({ queryKey: ["global-issues"] });
    },
  });

  const handleStatusChange = (newStatus: string) => {
    setStatus(newStatus as RepoIssue["status"]);
    setStatusChanged(newStatus !== currentStatus || note !== currentNote);
  };

  const handleNoteChange = (newNote: string) => {
    setNote(newNote);
    setStatusChanged(status !== currentStatus || newNote !== currentNote);
  };

  const handleOpen = () => {
    setStatus(currentStatus);
    setNote(currentNote);
    setStatusChanged(false);
  };

  const sc = statusConfig[status] ?? statusConfig.open;

  return (
    <Drawer
      anchor="right"
      open={!!issue}
      onClose={onClose}
      SlideProps={{ onEntered: handleOpen }}
      PaperProps={{
        sx: {
          width: { xs: "100%", sm: 500 },
          bgcolor: "background.default",
          borderLeft: "1px solid",
          borderColor: "divider",
        },
      }}
    >
      {issue && (
        <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
          {/* Header */}
          <Box
            sx={{
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              p: 3,
              pb: 2.5,
              borderBottom: "1px solid",
              borderColor: "divider",
            }}
          >
            <Box sx={{ flex: 1, minWidth: 0, pr: 2 }}>
              <Box sx={{ display: "flex", gap: 1, mb: 1.5, flexWrap: "wrap" }}>
                <Chip
                  label={issue.severity.toUpperCase()}
                  size="small"
                  sx={{
                    fontFamily: '"Space Mono",monospace',
                    fontSize: 10,
                    fontWeight: 700,
                    bgcolor: `${severityColor[issue.severity]}18`,
                    color: severityColor[issue.severity],
                    border: `1px solid ${severityColor[issue.severity]}40`,
                  }}
                />
                <Chip
                  label={categoryLabel[issue.category] ?? issue.category}
                  size="small"
                  sx={{
                    fontFamily: '"Space Mono",monospace',
                    fontSize: 10,
                    bgcolor: "rgba(0,212,255,0.08)",
                    color: "primary.main",
                    border: "1px solid rgba(0,212,255,0.2)",
                  }}
                />
                <Chip
                  label={issue.tool}
                  size="small"
                  sx={{
                    fontFamily: '"Space Mono",monospace',
                    fontSize: 10,
                    bgcolor: "rgba(255,255,255,0.04)",
                    color: "text.disabled",
                    border: "1px solid rgba(255,255,255,0.08)",
                  }}
                />
                <Chip
                  label={sc.label}
                  size="small"
                  sx={{
                    fontFamily: '"Space Mono",monospace',
                    fontSize: 10,
                    bgcolor: sc.bg,
                    color: sc.color,
                    border: `1px solid ${sc.border}`,
                  }}
                />
              </Box>
              <Typography
                sx={{
                  fontFamily: '"Space Mono",monospace',
                  fontSize: 14,
                  fontWeight: 700,
                  lineHeight: 1.5,
                  wordBreak: "break-word",
                }}
              >
                {issue.title}
              </Typography>
            </Box>
            <IconButton size="small" onClick={onClose} sx={{ flexShrink: 0 }}>
              <CloseIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Box>

          {/* Body */}
          <Box sx={{ flex: 1, overflowY: "auto", p: 3 }}>
            {/* Status control */}
            {repoId && (
              <Box
                sx={{
                  bgcolor: "rgba(0,0,0,0.2)",
                  border: "1px solid",
                  borderColor: "divider",
                  borderRadius: 2,
                  p: 2.5,
                  mb: 3,
                }}
              >
                <Typography
                  sx={{
                    fontFamily: '"Space Mono",monospace',
                    fontSize: 10,
                    color: "text.disabled",
                    letterSpacing: ".08em",
                    textTransform: "uppercase",
                    mb: 2,
                  }}
                >
                  Status
                </Typography>

                <FormControl fullWidth size="small" sx={{ mb: 2 }}>
                  <Select
                    value={status}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    sx={{ fontSize: 13 }}
                  >
                    {Object.entries(statusConfig).map(([val, cfg]) => (
                      <MenuItem key={val} value={val}>
                        <Box
                          sx={{ display: "flex", alignItems: "center", gap: 1 }}
                        >
                          <Box
                            sx={{
                              width: 8,
                              height: 8,
                              borderRadius: "50%",
                              bgcolor: cfg.color,
                            }}
                          />
                          <Typography sx={{ fontSize: 13 }}>
                            {cfg.label}
                          </Typography>
                        </Box>
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <TextField
                  fullWidth
                  size="small"
                  multiline
                  rows={2}
                  placeholder="Add a note (optional)…"
                  value={note}
                  onChange={(e) => handleNoteChange(e.target.value)}
                  sx={{ mb: 2, "& .MuiOutlinedInput-root": { fontSize: 13 } }}
                />

                {statusChanged && (
                  <Button
                    fullWidth
                    variant="contained"
                    size="small"
                    onClick={() => mutation.mutate()}
                    disabled={mutation.isPending}
                    sx={{ fontSize: 12 }}
                  >
                    {mutation.isPending ? "Saving…" : "Save Status"}
                  </Button>
                )}

                {mutation.isError && (
                  <Typography
                    sx={{
                      fontSize: 12,
                      color: "error.main",
                      mt: 1,
                      textAlign: "center",
                    }}
                  >
                    {
                      describeApiError(
                        mutation.error,
                        "Could not save the status. Please try again.",
                      ).message
                    }
                  </Typography>
                )}

                {issue.statusUpdatedAt && !statusChanged && (
                  <Typography
                    sx={{
                      fontSize: 11,
                      color: "text.disabled",
                      textAlign: "center",
                    }}
                  >
                    Updated {new Date(issue.statusUpdatedAt).toLocaleString()}
                  </Typography>
                )}
              </Box>
            )}
            {/* Description */}
            <Box sx={{ mb: 3 }}>
              <Typography
                sx={{
                  fontFamily: '"Space Mono",monospace',
                  fontSize: 10,
                  color: "text.disabled",
                  letterSpacing: ".08em",
                  textTransform: "uppercase",
                  mb: 1,
                }}
              >
                Description
              </Typography>
              <Typography
                sx={{
                  fontSize: 13,
                  color: "text.secondary",
                  lineHeight: 1.8,
                  whiteSpace: "pre-wrap",
                }}
              >
                {issue.description}
              </Typography>
            </Box>

            <Divider sx={{ mb: 3 }} />

            {issue.sourceUrl && (
              <Button
                href={issue.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                sx={{ mb: 2 }}
              >
                View analyzed code on GitHub
              </Button>
            )}
            {/* Code (Batch 4) */}
            {issue.snippet && (
              <>
                <Box sx={{ mb: 3 }}>
                  <Typography
                    sx={{
                      fontFamily: '"Space Mono",monospace',
                      fontSize: 10,
                      color: "text.disabled",
                      letterSpacing: ".08em",
                      textTransform: "uppercase",
                      mb: 1,
                    }}
                  >
                    Code
                  </Typography>
                  <CodeSnippet
                    snippet={issue.snippet}
                    startLine={issue.snippetStartLine ?? 1}
                    highlightFrom={issue.line}
                    highlightTo={issue.endLine}
                  />
                </Box>
                <Divider sx={{ mb: 3 }} />
              </>
            )}

            {/* AI verification (Batch 4) */}
            {issue.aiVerdict && (
              <>
                <Box
                  sx={{
                    mb: 3,
                    p: 2,
                    borderRadius: 1.5,
                    border: "1px solid",
                    borderColor: `${(VERDICT_STYLE[issue.aiVerdict] ?? VERDICT_STYLE.uncertain).color}55`,
                    bgcolor: `${(VERDICT_STYLE[issue.aiVerdict] ?? VERDICT_STYLE.uncertain).color}0f`,
                  }}
                >
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      mb: 1,
                    }}
                  >
                    <Typography
                      sx={{
                        fontFamily: '"Space Mono",monospace',
                        fontSize: 10,
                        color: "text.disabled",
                        letterSpacing: ".08em",
                        textTransform: "uppercase",
                      }}
                    >
                      AI verification
                    </Typography>
                    <Chip
                      label={`${(VERDICT_STYLE[issue.aiVerdict] ?? VERDICT_STYLE.uncertain).label}${
                        issue.aiConfidence != null
                          ? ` · ${Math.round(issue.aiConfidence * 100)}%`
                          : ""
                      }`}
                      size="small"
                      sx={{
                        fontFamily: '"Space Mono",monospace',
                        fontSize: 10,
                        height: 20,
                        color: (
                          VERDICT_STYLE[issue.aiVerdict] ??
                          VERDICT_STYLE.uncertain
                        ).color,
                        border: `1px solid ${(VERDICT_STYLE[issue.aiVerdict] ?? VERDICT_STYLE.uncertain).color}66`,
                        bgcolor: "transparent",
                      }}
                    />
                  </Box>
                  {issue.aiReason && (
                    <Typography
                      sx={{
                        fontSize: 13,
                        color: "text.secondary",
                        lineHeight: 1.7,
                      }}
                    >
                      {issue.aiReason}
                    </Typography>
                  )}
                  {issue.aiFix && (
                    <Typography
                      sx={{
                        fontSize: 13,
                        color: "text.primary",
                        lineHeight: 1.7,
                        mt: 1,
                      }}
                    >
                      <Box component="span" sx={{ fontWeight: 700 }}>
                        Suggested fix:{" "}
                      </Box>
                      {issue.aiFix}
                    </Typography>
                  )}
                  <Typography
                    sx={{ fontSize: 10.5, color: "text.disabled", mt: 1 }}
                  >
                    AI-generated — check before acting on it.
                  </Typography>
                </Box>
                <Divider sx={{ mb: 3 }} />
              </>
            )}

            {/* AI fix suggestion ("Show me the fix") */}
            {repoId && <FixSuggestionPanel issue={issue} repoId={repoId} />}

            {/* Location */}
            <Box sx={{ mb: 3 }}>
              <Typography
                sx={{
                  fontFamily: '"Space Mono",monospace',
                  fontSize: 10,
                  color: "text.disabled",
                  letterSpacing: ".08em",
                  textTransform: "uppercase",
                  mb: 1.5,
                }}
              >
                Location
              </Typography>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  bgcolor: "rgba(0,0,0,0.3)",
                  borderRadius: 1,
                  px: 1.5,
                  py: 1,
                  mb: 1.5,
                  border: "1px solid",
                  borderColor: "divider",
                }}
              >
                <Typography
                  sx={{
                    fontFamily: '"Space Mono",monospace',
                    fontSize: 12,
                    color: "primary.main",
                    wordBreak: "break-all",
                  }}
                >
                  {issue.filePath}
                </Typography>
                <Tooltip title="Copy path">
                  <IconButton
                    size="small"
                    onClick={() =>
                      navigator.clipboard.writeText(issue.filePath)
                    }
                    sx={{ ml: 1, flexShrink: 0 }}
                  >
                    <ContentCopyIcon
                      sx={{ fontSize: 13, color: "text.disabled" }}
                    />
                  </IconButton>
                </Tooltip>
              </Box>
              {issue.line && (
                <Box sx={{ display: "flex", gap: 3 }}>
                  <Box>
                    <Typography
                      sx={{ fontSize: 11, color: "text.disabled", mb: 0.5 }}
                    >
                      Line
                    </Typography>
                    <Typography
                      sx={{
                        fontFamily: '"Space Mono",monospace',
                        fontSize: 13,
                      }}
                    >
                      {issue.line}
                    </Typography>
                  </Box>
                  {issue.column && (
                    <Box>
                      <Typography
                        sx={{ fontSize: 11, color: "text.disabled", mb: 0.5 }}
                      >
                        Column
                      </Typography>
                      <Typography
                        sx={{
                          fontFamily: '"Space Mono",monospace',
                          fontSize: 13,
                        }}
                      >
                        {issue.column}
                      </Typography>
                    </Box>
                  )}
                  {issue.endLine && issue.endLine !== issue.line && (
                    <Box>
                      <Typography
                        sx={{ fontSize: 11, color: "text.disabled", mb: 0.5 }}
                      >
                        End Line
                      </Typography>
                      <Typography
                        sx={{
                          fontFamily: '"Space Mono",monospace',
                          fontSize: 13,
                        }}
                      >
                        {issue.endLine}
                      </Typography>
                    </Box>
                  )}
                </Box>
              )}
            </Box>

            {issue.relatedFile && (
              <>
                <Divider sx={{ mb: 3 }} />
                <Box sx={{ mb: 3 }}>
                  <Typography
                    sx={{
                      fontFamily: '"Space Mono",monospace',
                      fontSize: 10,
                      color: "text.disabled",
                      letterSpacing: ".08em",
                      textTransform: "uppercase",
                      mb: 1,
                    }}
                  >
                    Related File
                  </Typography>
                  <Typography
                    sx={{
                      fontFamily: '"Space Mono",monospace',
                      fontSize: 12,
                      color: "text.secondary",
                      wordBreak: "break-all",
                    }}
                  >
                    {issue.relatedFile}
                  </Typography>
                </Box>
              </>
            )}

            {issue.ruleId && (
              <>
                <Divider sx={{ mb: 3 }} />
                <Box>
                  <Typography
                    sx={{
                      fontFamily: '"Space Mono",monospace',
                      fontSize: 10,
                      color: "text.disabled",
                      letterSpacing: ".08em",
                      textTransform: "uppercase",
                      mb: 1,
                    }}
                  >
                    Rule
                  </Typography>
                  <Chip
                    label={issue.ruleId}
                    size="small"
                    sx={{
                      fontFamily: '"Space Mono",monospace',
                      fontSize: 11,
                      bgcolor: "rgba(255,255,255,0.04)",
                      color: "text.secondary",
                      border: "1px solid rgba(255,255,255,0.08)",
                    }}
                  />
                </Box>
              </>
            )}
          </Box>
        </Box>
      )}
    </Drawer>
  );
}
