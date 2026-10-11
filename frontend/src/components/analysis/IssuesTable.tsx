import { useState, useMemo } from "react";
import { Box, Typography, Chip, Stack } from "@mui/material";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { motion } from "framer-motion";
import type { IssueSeverity, IssueCategory, RepoIssue } from "../../types";
import SeverityChip from "../common/SeverityChip";
import { VERDICT_STYLE } from "./TriageCard";

const SEVERITIES: IssueSeverity[] = ["critical", "high", "medium", "low"];
const CATEGORIES: IssueCategory[] = [
  "security",
  "secrets",
  "code_quality",
  "duplication",
];

const CAT_COLORS: Record<IssueCategory, string> = {
  security: "#ff4455",
  secrets: "#a855f7",
  code_quality: "#00d4ff",
  duplication: "#ffb340",
};

// 1. Define status styling configuration
const statusConfig: Record<
  string,
  { label: string; bg: string; color: string; border: string }
> = {
  open: {
    label: "Open",
    bg: "rgba(255, 68, 85, 0.15)",
    color: "#ff4455",
    border: "#ff445555",
  },
  resolved: {
    label: "Resolved",
    bg: "rgba(34, 197, 94, 0.15)",
    color: "#22c55e",
    border: "#22c55e55",
  },
  ignored: {
    label: "Ignored",
    bg: "rgba(148, 163, 184, 0.15)",
    color: "#94a3b8",
    border: "#94a3b855",
  },
};

const COLUMNS: GridColDef[] = [
  {
    field: "severity",
    headerName: "Severity",
    width: 110,
    renderCell: (p) => <SeverityChip severity={p.value as IssueSeverity} />,
  },
  {
    field: "aiVerdict",
    headerName: "AI",
    width: 120,
    renderCell: (p) => {
      const verdict = p.value as string | null | undefined;
      if (!verdict) {
        return (
          <Typography
            sx={{
              fontFamily: '"Space Mono",monospace',
              fontSize: 10,
              color: "text.disabled",
            }}
          >
            —
          </Typography>
        );
      }
      const style = VERDICT_STYLE[verdict] ?? VERDICT_STYLE.uncertain;
      const conf = (p.row as RepoIssue).aiConfidence;
      return (
        <Chip
          label={style.label}
          size="small"
          title={
            conf != null
              ? `AI confidence ${Math.round(conf * 100)}%`
              : undefined
          }
          sx={{
            fontFamily: '"Space Mono",monospace',
            fontSize: 9,
            height: 18,
            bgcolor: `${style.color}1f`,
            color: style.color,
            border: `1px solid ${style.color}55`,
          }}
        />
      );
    },
  },
  // 2. Add the Status column here
  {
    field: "status",
    headerName: "Status",
    width: 100,
    renderCell: (p) => {
      const issue = p.row as RepoIssue & { status?: string };
      const statusKey = issue?.status ?? "open";
      const config = statusConfig[statusKey];

      return (
        <Chip
          label={config?.label ?? "Open"}
          size="small"
          sx={{
            fontFamily: '"Space Mono",monospace',
            fontSize: 9,
            height: 18,
            bgcolor: config?.bg ?? "transparent",
            color: config?.color ?? "text.disabled",
            border: `1px solid ${config?.border ?? "transparent"}`,
          }}
        />
      );
    },
  },
  {
    field: "category",
    headerName: "Category",
    width: 130,
    renderCell: (p) => {
      const c = CAT_COLORS[p.value as IssueCategory] ?? "#7a9ab8";
      return (
        <Chip
          label={p.value}
          size="small"
          sx={{
            bgcolor: `${c}18`,
            color: c,
            border: `1px solid ${c}44`,
            fontFamily: '"Space Mono",monospace',
            fontSize: 10,
            height: 20,
          }}
        />
      );
    },
  },
  {
    field: "tool",
    headerName: "Tool",
    width: 100,
    renderCell: (p) => (
      <Typography
        sx={{
          fontFamily: '"Space Mono",monospace',
          fontSize: 11,
          color: "text.secondary",
        }}
      >
        {p.value}
      </Typography>
    ),
  },
  {
    field: "title",
    headerName: "Rule",
    width: 220,
    renderCell: (p) => (
      <Typography
        sx={{
          fontFamily: '"Space Mono",monospace',
          fontSize: 11,
          color: "text.primary",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {p.value}
      </Typography>
    ),
  },
  {
    field: "description",
    headerName: "Description",
    flex: 1,
    minWidth: 200,
    renderCell: (p) => (
      <Typography
        sx={{
          fontSize: 12,
          color: "text.secondary",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {p.value}
      </Typography>
    ),
  },
  {
    field: "filePath",
    headerName: "File",
    width: 200,
    renderCell: (p) => {
      const parts = (p.value as string).split("/");
      const file = parts.slice(-2).join("/");
      return (
        <Typography
          sx={{
            fontFamily: '"Space Mono",monospace',
            fontSize: 10,
            color: "text.disabled",
          }}
        >
          {file}
        </Typography>
      );
    },
  },
  {
    field: "line",
    headerName: "Line",
    width: 70,
    renderCell: (p) => (
      <Typography
        sx={{
          fontFamily: '"Space Mono",monospace',
          fontSize: 11,
          color: "text.disabled",
        }}
      >
        {p.value ?? "—"}
      </Typography>
    ),
  },
];

interface Props {
  issues: RepoIssue[];
  onIssueClick?: (issue: RepoIssue) => void;
}

export default function IssuesTable({ issues, onIssueClick }: Props) {
  const [severityFilter, setSeverityFilter] = useState<IssueSeverity | null>(
    null,
  );
  const [categoryFilter, setCategoryFilter] = useState<IssueCategory | null>(
    null,
  );

  const [hideFalseAlarms, setHideFalseAlarms] = useState(false);
  const falseAlarmCount = useMemo(
    () => issues.filter((i) => i.aiVerdict === "false_positive").length,
    [issues],
  );

  const filtered = useMemo(
    () =>
      issues.filter((i) => {
        if (severityFilter && i.severity !== severityFilter) return false;
        if (categoryFilter && i.category !== categoryFilter) return false;
        if (hideFalseAlarms && i.aiVerdict === "false_positive") return false;
        return true;
      }),
    [issues, severityFilter, categoryFilter, hideFalseAlarms],
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.2 }}
    >
      <Box sx={{ mb: 2 }}>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <Chip
            label="All severity"
            size="small"
            onClick={() => setSeverityFilter(null)}
            sx={{
              bgcolor: !severityFilter ? "rgba(0,212,255,0.15)" : "transparent",
              color: !severityFilter ? "primary.main" : "text.secondary",
              border: "1px solid",
              borderColor: !severityFilter ? "primary.main" : "divider",
              fontFamily: '"Space Mono",monospace',
              fontSize: 10,
              cursor: "pointer",
            }}
          />
          {SEVERITIES.map((s) => (
            <Chip
              key={s}
              label={s}
              size="small"
              onClick={() => setSeverityFilter(severityFilter === s ? null : s)}
              sx={{
                bgcolor:
                  severityFilter === s ? "rgba(255,68,85,0.15)" : "transparent",
                color: severityFilter === s ? "#ff4455" : "text.secondary",
                border: "1px solid",
                borderColor: severityFilter === s ? "#ff4455" : "divider",
                fontFamily: '"Space Mono",monospace',
                fontSize: 10,
                cursor: "pointer",
              }}
            />
          ))}
          <Box sx={{ width: 8 }} />
          {CATEGORIES.map((c) => (
            <Chip
              key={c}
              label={c.replace("_", " ")}
              size="small"
              onClick={() => setCategoryFilter(categoryFilter === c ? null : c)}
              sx={{
                bgcolor:
                  categoryFilter === c ? `${CAT_COLORS[c]}22` : "transparent",
                color: categoryFilter === c ? CAT_COLORS[c] : "text.secondary",
                border: "1px solid",
                borderColor: categoryFilter === c ? CAT_COLORS[c] : "divider",
                fontFamily: '"Space Mono",monospace',
                fontSize: 10,
                cursor: "pointer",
              }}
            />
          ))}
          {falseAlarmCount > 0 && (
            <>
              <Box sx={{ width: 8 }} />
              <Chip
                label={`Hide likely false alarms (${falseAlarmCount})`}
                size="small"
                onClick={() => setHideFalseAlarms((v) => !v)}
                sx={{
                  bgcolor: hideFalseAlarms
                    ? "rgba(34,197,94,0.15)"
                    : "transparent",
                  color: hideFalseAlarms ? "#22c55e" : "text.secondary",
                  border: "1px solid",
                  borderColor: hideFalseAlarms ? "#22c55e" : "divider",
                  fontFamily: '"Space Mono",monospace',
                  fontSize: 10,
                  cursor: "pointer",
                }}
              />
            </>
          )}
        </Stack>
      </Box>

      <Box sx={{ height: 420 }}>
        <DataGrid
          rows={filtered}
          columns={COLUMNS}
          pageSizeOptions={[10, 25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 10 } } }}
          density="compact"
          disableRowSelectionOnClick
          onRowClick={(params) => onIssueClick?.(params.row as RepoIssue)}
          sx={{
            border: "1px solid #1e2d3d",
            borderRadius: 2,
            "& .MuiDataGrid-row": {
              cursor: "pointer",
              "&:hover": {
                bgcolor: "rgba(255, 255, 255, 0.03)",
              },
            },
            "& .MuiDataGrid-footerContainer": {
              borderTop: "1px solid #1e2d3d",
            },
          }}
        />
      </Box>
    </motion.div>
  );
}
