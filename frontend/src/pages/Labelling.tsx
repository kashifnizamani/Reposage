import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  LinearProgress,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { getLabellingQueue, getResearchStatus, labelIssue } from "../api";
import CodeSnippet from "../components/common/CodeSnippet";
import SeverityChip from "../components/common/SeverityChip";
import type { HumanLabel, IssueSeverity, LabellingIssue } from "../types";

const mono = '"Space Mono",monospace';

const LABELS: {
  value: HumanLabel;
  text: string;
  key: string;
  color: string;
}[] = [
  { value: "true_positive", text: "Real problem", key: "1", color: "#ff8c42" },
  { value: "false_positive", text: "False alarm", key: "2", color: "#22c55e" },
  { value: "unsure", text: "Unsure", key: "3", color: "#94a3b8" },
];

/**
 * Research tool: label the evaluation sample as real problem / false alarm.
 * The AI verdict is never shown here (blind labelling).
 */
/**
 * Internal research tool. Only available when the backend runs with
 * RESEARCH_MODE=true; otherwise explains that it is switched off.
 */
export default function Labelling() {
  const { data, isLoading } = useQuery({
    queryKey: ["research-status"],
    queryFn: getResearchStatus,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  if (isLoading) {
    return (
      <Box sx={{ textAlign: "center", py: 10 }}>
        <CircularProgress size={28} />
      </Box>
    );
  }

  if (!data?.enabled) {
    return (
      <Box sx={{ maxWidth: 640, mx: "auto", p: { xs: 2, md: 4 } }}>
        <Alert severity="info">
          The Labelling page is an internal research tool and is switched off.
          To use it, add <code>RESEARCH_MODE=true</code> to the backend{" "}
          <code>.env</code> file and restart the backend.
        </Alert>
      </Box>
    );
  }

  return <LabellingTool />;
}

function LabellingTool() {
  const queryClient = useQueryClient();
  const [labeler, setLabeler] = useState<1 | 2>(1);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [history, setHistory] = useState<
    { issue: LabellingIssue; label: HumanLabel }[]
  >([]);
  const [reviewing, setReviewing] = useState<LabellingIssue | null>(null);

  const { data, isLoading, isError, isFetching } = useQuery({
    queryKey: ["labelling-queue", labeler],
    queryFn: () => getLabellingQueue(labeler),
  });

  // Reset session state when switching labeller
  useEffect(() => {
    setDone(new Set());
    setHistory([]);
    setReviewing(null);
  }, [labeler]);

  const remaining = useMemo(
    () => (data?.issues ?? []).filter((i) => !done.has(i.id)),
    [data, done],
  );
  const current = reviewing ?? remaining[0] ?? null;
  const labeledNow =
    (data?.labeled ?? 0) +
    (data?.issues ?? []).filter((i) => done.has(i.id)).length;
  const total = data?.total ?? 0;

  const save = useMutation({
    mutationFn: ({
      issue,
      label,
    }: {
      issue: LabellingIssue;
      label: HumanLabel;
    }) => labelIssue(issue.id, label, labeler),
    onSuccess: (_, { issue, label }) => {
      setDone((prev) => new Set(prev).add(issue.id));
      setHistory((prev) => [
        ...prev.filter((h) => h.issue.id !== issue.id),
        { issue, label },
      ]);
      setReviewing(null);
      // Fetch the next batch when this one runs out
      if (remaining.filter((i) => i.id !== issue.id).length === 0) {
        queryClient.invalidateQueries({
          queryKey: ["labelling-queue", labeler],
        });
      }
    },
  });

  const choose = useCallback(
    (label: HumanLabel) => {
      if (current && !save.isPending) save.mutate({ issue: current, label });
    },
    [current, save],
  );

  const goBack = useCallback(() => {
    const last = history[history.length - 1];
    if (last) {
      setReviewing(last.issue);
      setHistory((prev) => prev.slice(0, -1));
    }
  }, [history]);

  // Keyboard shortcuts: 1 / 2 / 3 to label, Backspace to go back
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      const match = LABELS.find((l) => l.key === e.key);
      if (match) choose(match.value);
      if (e.key === "Backspace") {
        e.preventDefault();
        goBack();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose, goBack]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
    >
      <Box sx={{ maxWidth: 980, mx: "auto", p: { xs: 2, md: 4 } }}>
        {/* Header */}
        <Box
          sx={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 2,
            flexWrap: "wrap",
            mb: 3,
          }}
        >
          <Box>
            <Typography
              sx={{ fontFamily: mono, fontSize: 20, fontWeight: 700 }}
            >
              Issue labelling
            </Typography>
            <Typography
              sx={{
                fontSize: 13,
                color: "text.secondary",
                mt: 0.5,
                maxWidth: 560,
              }}
            >
              Decide for each issue whether it is a <b>real problem</b> or a{" "}
              <b>false alarm</b>, using only the code shown. The AI&apos;s
              opinion is hidden on purpose. Keys: <b>1</b> real · <b>2</b> false
              alarm · <b>3</b> unsure · <b>Backspace</b> back.
            </Typography>
          </Box>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={labeler}
            onChange={(_, v) => v && setLabeler(v)}
          >
            <ToggleButton value={1} sx={{ fontFamily: mono, fontSize: 11 }}>
              Labeller 1
            </ToggleButton>
            <ToggleButton value={2} sx={{ fontFamily: mono, fontSize: 11 }}>
              Labeller 2
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>

        {/* Progress */}
        {total > 0 && (
          <Box sx={{ mb: 3 }}>
            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                mb: 0.75,
              }}
            >
              <Typography
                sx={{ fontFamily: mono, fontSize: 11, color: "text.secondary" }}
              >
                {labeler === 2 ? "Second-rater subset" : "Evaluation sample"}
              </Typography>
              <Typography
                sx={{ fontFamily: mono, fontSize: 11, color: "text.secondary" }}
              >
                {labeledNow} / {total} ({Math.round((labeledNow / total) * 100)}
                %)
              </Typography>
            </Box>
            <LinearProgress
              variant="determinate"
              value={(labeledNow / total) * 100}
              sx={{ height: 6, borderRadius: 3 }}
            />
          </Box>
        )}

        {isLoading && (
          <Box sx={{ textAlign: "center", py: 10 }}>
            <CircularProgress size={28} />
          </Box>
        )}

        {isError && (
          <Alert severity="error">
            Could not load the labelling queue. Is the backend running?
          </Alert>
        )}

        {data && total === 0 && (
          <Alert severity="info">
            No evaluation sample yet. In the backend folder run{" "}
            <code>
              npm run research:benchmark -- --user &lt;github-username&gt;
            </code>{" "}
            and then{" "}
            <code>
              npm run research:sample -- --user &lt;github-username&gt;
            </code>
            , and reload this page.
          </Alert>
        )}

        {data && total > 0 && !current && !isFetching && (
          <Box
            sx={{
              textAlign: "center",
              py: 8,
              bgcolor: "background.paper",
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 2,
            }}
          >
            <Typography
              sx={{ fontFamily: mono, fontSize: 16, fontWeight: 700, mb: 1 }}
            >
              All done 🎉
            </Typography>
            <Typography sx={{ fontSize: 13, color: "text.secondary" }}>
              Every issue in this {labeler === 2 ? "subset" : "sample"} is
              labelled. Next: run <code>npm run research:evaluate</code>.
            </Typography>
            {history.length > 0 && (
              <Button sx={{ mt: 2 }} onClick={goBack}>
                Review the last one
              </Button>
            )}
          </Box>
        )}

        {/* Current issue */}
        {current && (
          <Box
            sx={{
              bgcolor: "background.paper",
              border: "1px solid",
              borderColor: reviewing ? "#a855f7" : "divider",
              borderRadius: 2,
              p: 3,
            }}
          >
            {reviewing && (
              <Alert severity="info" sx={{ mb: 2, py: 0 }}>
                Reviewing a previous issue — choose a label again to change it.
              </Alert>
            )}
            <Stack
              direction="row"
              spacing={1}
              sx={{ mb: 1.5, flexWrap: "wrap" }}
              useFlexGap
            >
              <SeverityChip severity={current.severity as IssueSeverity} />
              <Chip
                label={current.tool}
                size="small"
                sx={{ fontFamily: mono, fontSize: 10, height: 20 }}
              />
              <Chip
                label={current.category.replace("_", " ")}
                size="small"
                sx={{ fontFamily: mono, fontSize: 10, height: 20 }}
              />
              <Chip
                label={current.repository}
                size="small"
                variant="outlined"
                sx={{ fontFamily: mono, fontSize: 10, height: 20 }}
              />
            </Stack>

            <Typography
              sx={{
                fontFamily: mono,
                fontSize: 13,
                fontWeight: 700,
                mb: 0.5,
                wordBreak: "break-word",
              }}
            >
              {current.ruleId ?? current.title}
            </Typography>
            <Typography
              sx={{
                fontSize: 13,
                color: "text.secondary",
                mb: 2,
                whiteSpace: "pre-wrap",
                lineHeight: 1.7,
              }}
            >
              {current.description.length > 600
                ? current.description.slice(0, 600) + "…"
                : current.description}
            </Typography>

            <Typography
              sx={{
                fontFamily: mono,
                fontSize: 11,
                color: "text.disabled",
                mb: 1,
                wordBreak: "break-all",
              }}
            >
              {current.filePath}
              {current.line ? `:${current.line}` : ""}
              {current.relatedFile ? `  ↔  ${current.relatedFile}` : ""}
            </Typography>

            {current.snippet ? (
              <CodeSnippet
                snippet={current.snippet}
                startLine={current.snippetStartLine ?? 1}
                highlightFrom={current.line}
                highlightTo={current.endLine}
                maxHeight={380}
              />
            ) : (
              <Alert severity="warning">
                No code available for this issue — label from the message, or
                choose Unsure.
              </Alert>
            )}

            <Stack
              direction="row"
              spacing={1.5}
              sx={{ mt: 3, flexWrap: "wrap" }}
              useFlexGap
            >
              {LABELS.map((l) => (
                <Button
                  key={l.value}
                  variant="outlined"
                  disabled={save.isPending}
                  onClick={() => choose(l.value)}
                  sx={{
                    borderColor: l.color,
                    color: l.color,
                    fontFamily: mono,
                    fontSize: 12,
                    px: 2.5,
                  }}
                >
                  <Box component="span" sx={{ opacity: 0.6, mr: 1 }}>
                    {l.key}
                  </Box>
                  {l.text}
                </Button>
              ))}
              <Box sx={{ flex: 1 }} />
              <Button
                disabled={!history.length || save.isPending}
                onClick={goBack}
                sx={{ fontSize: 12 }}
              >
                ← Back
              </Button>
            </Stack>
            {save.isError && (
              <Alert severity="error" sx={{ mt: 2 }}>
                Saving failed — check the backend and try again.
              </Alert>
            )}
          </Box>
        )}
      </Box>
    </motion.div>
  );
}
