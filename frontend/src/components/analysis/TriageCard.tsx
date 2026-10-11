import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { triageReport } from "../../api";
import type { LatestReport } from "../../types";

interface Props {
  report: LatestReport;
  repoId: string;
  healthScore: number | null;
}

const mono = '"Space Mono",monospace';

export const VERDICT_STYLE: Record<string, { label: string; color: string }> = {
  true_positive: { label: "Real problem", color: "#ff8c42" },
  false_positive: { label: "Likely false alarm", color: "#22c55e" },
  uncertain: { label: "Uncertain", color: "#94a3b8" },
};

function Stat({
  label,
  value,
  color,
}: {
  label: string;
  value: string | number;
  color?: string;
}) {
  return (
    <Box sx={{ textAlign: "center", minWidth: 90 }}>
      <Typography
        sx={{
          fontFamily: mono,
          fontSize: 22,
          fontWeight: 700,
          color: color ?? "text.primary",
        }}
      >
        {value}
      </Typography>
      <Typography sx={{ fontSize: 11, color: "text.secondary" }}>
        {label}
      </Typography>
    </Box>
  );
}

/**
 * "Verify with AI" — Gemini checks the most severe issues and marks each one as a
 * real problem, a likely false alarm or uncertain; then shows the adjusted score.
 */
export default function TriageCard({ report, repoId, healthScore }: Props) {
  const queryClient = useQueryClient();
  const status = report.triageStatus ?? "none";

  const start = useMutation({
    mutationFn: () => triageReport(report.id),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["repo", repoId] }),
  });

  const verified = report.issues.filter((i) => i.aiVerdict);
  const count = (v: string) => verified.filter((i) => i.aiVerdict === v).length;
  const running = status === "running" || start.isPending;
  const adjusted = report.adjustedScore;
  const delta =
    adjusted != null && healthScore != null
      ? Math.round(adjusted - healthScore)
      : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
    >
      <Box
        sx={{
          mb: 4,
          p: 3,
          bgcolor: "background.paper",
          border: "1px solid",
          borderColor: running ? "rgba(168,85,247,0.4)" : "divider",
          borderRadius: 2,
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 2,
            flexWrap: "wrap",
          }}
        >
          <Box sx={{ flex: 1, minWidth: 260 }}>
            <Box
              sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5 }}
            >
              <AutoAwesomeIcon sx={{ fontSize: 18, color: "#a855f7" }} />
              <Typography
                sx={{ fontFamily: mono, fontSize: 13, fontWeight: 700 }}
              >
                AI issue verification
              </Typography>
              {status === "completed" && (
                <Chip
                  label="done"
                  size="small"
                  sx={{ height: 18, fontSize: 10, fontFamily: mono }}
                />
              )}
            </Box>
            <Typography
              sx={{ fontSize: 12.5, color: "text.secondary", lineHeight: 1.7 }}
            >
              {status === "none" &&
                "Static-analysis tools raise false alarms. Let AI read the code around the most severe issues and mark each one as a real problem or a likely false alarm."}
              {running &&
                `Verifying issues with AI… ${verified.length} checked so far. This can take a few minutes on the free tier.`}
              {status === "completed" &&
                `${verified.length} issues checked. Open any issue to see the AI's reason and suggested fix.`}
              {status === "failed" &&
                `Verification stopped: ${report.triageError ?? "unknown error"}. Already-checked issues are kept — retry to continue.`}
            </Typography>
          </Box>

          {(status === "none" || status === "failed") && (
            <Button
              variant="outlined"
              startIcon={
                start.isPending ? (
                  <CircularProgress size={14} />
                ) : (
                  <AutoAwesomeIcon />
                )
              }
              disabled={start.isPending}
              onClick={() => start.mutate()}
              sx={{
                borderColor: "#a855f7",
                color: "#a855f7",
                whiteSpace: "nowrap",
              }}
            >
              {status === "failed" ? "Retry verification" : "Verify with AI"}
            </Button>
          )}
          {running && <CircularProgress size={22} sx={{ color: "#a855f7" }} />}
        </Box>

        {verified.length > 0 && (
          <Stack
            direction="row"
            spacing={2}
            sx={{ mt: 2.5, flexWrap: "wrap" }}
            useFlexGap
          >
            <Stat
              label="Real problems"
              value={count("true_positive")}
              color={VERDICT_STYLE.true_positive.color}
            />
            <Stat
              label="Likely false alarms"
              value={count("false_positive")}
              color={VERDICT_STYLE.false_positive.color}
            />
            <Stat
              label="Uncertain"
              value={count("uncertain")}
              color={VERDICT_STYLE.uncertain.color}
            />
            <Box sx={{ flex: 1 }} />
            <Tooltip title="Health score if the likely false alarms (AI confidence ≥ 70%) are ignored">
              <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                <Stat
                  label="Health score"
                  value={healthScore != null ? Math.round(healthScore) : "—"}
                />
                <Typography sx={{ color: "text.disabled" }}>→</Typography>
                <Stat
                  label="Adjusted score"
                  value={adjusted != null ? Math.round(adjusted) : "—"}
                  color={delta != null && delta > 0 ? "#22c55e" : undefined}
                />
              </Box>
            </Tooltip>
          </Stack>
        )}

        {status === "completed" && adjusted == null && (
          <Typography sx={{ mt: 1.5, fontSize: 11.5, color: "text.disabled" }}>
            Run the analysis again to get an adjusted score (this report was
            created before the feature existed).
          </Typography>
        )}
      </Box>
    </motion.div>
  );
}
