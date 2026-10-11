import { useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  Tooltip,
  Typography,
} from "@mui/material";
import AutoFixHighIcon from "@mui/icons-material/AutoFixHigh";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import RefreshIcon from "@mui/icons-material/Refresh";
import CheckIcon from "@mui/icons-material/Check";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { getFixSuggestion } from "../../api";
import { describeApiError } from "../../api/errors";
import type { FixSuggestion, RepoIssue } from "../../types";
import { lineDiff } from "../../utils/lineDiff";
import CodeSnippet from "../common/CodeSnippet";

const mono = '"Space Mono",monospace';
const ACCENT = "#a855f7";

interface Props {
  issue: RepoIssue;
  repoId: string;
}

function SectionLabel({ children }: { children: string }) {
  return (
    <Typography
      sx={{
        fontFamily: mono,
        fontSize: 10,
        color: "text.disabled",
        letterSpacing: ".08em",
        textTransform: "uppercase",
        mb: 0.75,
      }}
    >
      {children}
    </Typography>
  );
}

/** Before → after view: removed lines in red, added lines in green. */
function FixDiff({ fix }: { fix: FixSuggestion }) {
  const [copied, setCopied] = useState(false);
  const lines = useMemo(
    () => lineDiff(fix.originalCode ?? "", fix.fixedCode ?? ""),
    [fix.originalCode, fix.fixedCode],
  );
  let lineNo = (fix.originalStartLine ?? 1) - 1;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(fix.fixedCode ?? "");
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard not available (e.g. http) — ignore
    }
  };

  return (
    <Box sx={{ position: "relative" }}>
      <Tooltip title={copied ? "Copied!" : "Copy the fixed code"}>
        <IconButton
          size="small"
          onClick={copy}
          sx={{
            position: "absolute",
            top: 4,
            right: 4,
            zIndex: 1,
            color: "#9fb3c8",
          }}
        >
          {copied ? (
            <CheckIcon sx={{ fontSize: 16 }} />
          ) : (
            <ContentCopyIcon sx={{ fontSize: 16 }} />
          )}
        </IconButton>
      </Tooltip>
      <Box
        sx={{
          fontFamily: mono,
          fontSize: 11.5,
          lineHeight: 1.7,
          bgcolor: "#0b1320",
          border: "1px solid #1e2d3d",
          borderRadius: 1.5,
          overflow: "auto",
          maxHeight: 360,
          py: 0.5,
        }}
      >
        {lines.map((line, i) => {
          if (line.type !== "added") lineNo++;
          const removed = line.type === "removed";
          const added = line.type === "added";
          return (
            <Box
              key={i}
              sx={{
                display: "flex",
                bgcolor: removed
                  ? "rgba(248,81,73,0.15)"
                  : added
                    ? "rgba(46,160,67,0.18)"
                    : "transparent",
              }}
            >
              <Box
                component="span"
                sx={{
                  width: 44,
                  flexShrink: 0,
                  textAlign: "right",
                  pr: 1,
                  color: "#3d5570",
                  userSelect: "none",
                }}
              >
                {added ? "" : lineNo}
              </Box>
              <Box
                component="span"
                sx={{
                  width: 16,
                  flexShrink: 0,
                  color: removed
                    ? "#f85149"
                    : added
                      ? "#3fb950"
                      : "transparent",
                  userSelect: "none",
                }}
              >
                {removed ? "−" : added ? "+" : " "}
              </Box>
              <Box
                component="span"
                sx={{
                  whiteSpace: "pre",
                  pr: 5,
                  color: removed ? "#ffb4ae" : added ? "#aff5b4" : "#c7d4e2",
                  textDecoration: removed ? "line-through" : "none",
                  textDecorationColor: "rgba(248,81,73,0.5)",
                }}
              >
                {line.text || " "}
              </Box>
            </Box>
          );
        })}
      </Box>
      <Typography sx={{ fontSize: 10.5, color: "text.disabled", mt: 0.5 }}>
        <Box component="span" sx={{ color: "#f85149" }}>
          −
        </Box>{" "}
        removed ·{" "}
        <Box component="span" sx={{ color: "#3fb950" }}>
          +
        </Box>{" "}
        added
      </Typography>
    </Box>
  );
}

/**
 * "How to fix it" — asks the AI for a student-friendly explanation and a
 * before/after version of the flagged code. The answer is saved on the issue,
 * so opening it again is instant and free.
 */
export default function FixSuggestionPanel({ issue, repoId }: Props) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (refresh: boolean) => getFixSuggestion(issue.id, refresh),
    onSuccess: (fix) => {
      // Keep it in the repository data, so the drawer shows it next time
      queryClient.setQueryData(["repo", repoId], (old: any) => {
        if (!old?.latestReport?.issues) return old;
        return {
          ...old,
          latestReport: {
            ...old.latestReport,
            issues: old.latestReport.issues.map((i: RepoIssue) =>
              i.id === issue.id ? { ...i, fixSuggestion: fix } : i,
            ),
          },
        };
      });
    },
  });

  const fix: FixSuggestion | null | undefined =
    mutation.data ?? issue.fixSuggestion;
  const loading = mutation.isPending;
  const error = mutation.isError
    ? describeApiError(
        mutation.error,
        "Could not get a fix suggestion. Please try again.",
      )
    : null;

  return (
    <Box
      sx={{
        mb: 3,
        p: 2,
        borderRadius: 1.5,
        border: "1px solid",
        borderColor: fix ? `${ACCENT}55` : "divider",
        bgcolor: fix ? `${ACCENT}0d` : "transparent",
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
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
          <AutoFixHighIcon sx={{ fontSize: 16, color: ACCENT }} />
          <Typography sx={{ fontFamily: mono, fontSize: 12, fontWeight: 700 }}>
            How to fix it
          </Typography>
        </Box>
        {fix && !loading && (
          <Tooltip title="Ask the AI for a different suggestion">
            <IconButton size="small" onClick={() => mutation.mutate(true)}>
              <RefreshIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
        )}
      </Box>

      {/* Not generated yet */}
      {!fix && !loading && !error && (
        <>
          <Typography
            sx={{
              fontSize: 12.5,
              color: "text.secondary",
              lineHeight: 1.7,
              mb: 1.5,
            }}
          >
            Get a simple explanation of this problem, step-by-step instructions
            and the corrected code.
          </Typography>
          <Button
            variant="outlined"
            size="small"
            startIcon={<AutoFixHighIcon />}
            onClick={() => mutation.mutate(false)}
            sx={{ borderColor: ACCENT, color: ACCENT }}
          >
            Show me the fix
          </Button>
        </>
      )}

      {/* Working */}
      {loading && (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, py: 1 }}>
          <CircularProgress size={18} sx={{ color: ACCENT }} />
          <Typography sx={{ fontSize: 12.5, color: "text.secondary" }}>
            Working out the best fix… this can take a few seconds.
          </Typography>
        </Box>
      )}

      {/* Error */}
      {error && !loading && (
        <Alert
          severity="error"
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => mutation.mutate(Boolean(fix))}
            >
              Try again
            </Button>
          }
          sx={{ mb: fix ? 1.5 : 0 }}
        >
          {error.message}
        </Alert>
      )}

      {/* Suggestion */}
      {fix && !loading && (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <Box>
            <Typography
              sx={{ fontSize: 13.5, lineHeight: 1.7, fontWeight: 600 }}
            >
              {fix.summary}
            </Typography>
            {fix.whyItMatters && (
              <Typography
                sx={{
                  fontSize: 13,
                  color: "text.secondary",
                  lineHeight: 1.7,
                  mt: 0.5,
                }}
              >
                <Box component="span" sx={{ fontWeight: 700 }}>
                  Why it matters:{" "}
                </Box>
                {fix.whyItMatters}
              </Typography>
            )}
          </Box>

          {fix.steps.length > 0 && (
            <Box>
              <SectionLabel>Steps</SectionLabel>
              <Box component="ol" sx={{ m: 0, pl: 2.5 }}>
                {fix.steps.map((step, i) => (
                  <Typography
                    component="li"
                    key={i}
                    sx={{
                      fontSize: 13,
                      lineHeight: 1.7,
                      color: "text.secondary",
                    }}
                  >
                    {step}
                  </Typography>
                ))}
              </Box>
            </Box>
          )}

          {fix.originalCode && fix.fixedCode && (
            <Box>
              <SectionLabel>Before → after</SectionLabel>
              <FixDiff fix={fix} />
            </Box>
          )}

          {fix.originalCode && !fix.fixedCode && (
            <Box>
              <SectionLabel>Code</SectionLabel>
              <CodeSnippet
                snippet={fix.originalCode}
                startLine={fix.originalStartLine ?? 1}
                highlightFrom={issue.line}
                highlightTo={issue.endLine}
                maxHeight={240}
              />
              <Typography
                sx={{ fontSize: 11.5, color: "text.disabled", mt: 0.5 }}
              >
                No direct code change is suggested here; follow the steps above.
              </Typography>
            </Box>
          )}

          {fix.changes.length > 0 && (
            <Box>
              <SectionLabel>What changed</SectionLabel>
              <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                {fix.changes.map((change, i) => (
                  <Typography
                    component="li"
                    key={i}
                    sx={{
                      fontSize: 12.5,
                      lineHeight: 1.7,
                      color: "text.secondary",
                    }}
                  >
                    {change}
                  </Typography>
                ))}
              </Box>
            </Box>
          )}

          {fix.caution && (
            <Alert
              severity="warning"
              sx={{ py: 0, "& .MuiAlert-message": { fontSize: 12.5 } }}
            >
              {fix.caution}
            </Alert>
          )}

          <Typography sx={{ fontSize: 10.5, color: "text.disabled" }}>
            AI-generated — read it and test your code after applying the fix.
            When it is fixed, set the status above to "Fixed".
          </Typography>
        </Box>
      )}
    </Box>
  );
}
