import {
  Box,
  Typography,
  Grid,
  Chip,
  CircularProgress,
  Alert,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Pagination,
  TextField,
  InputAdornment,
  Drawer,
  Paper,
  IconButton,
  Tooltip,
  Divider,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getGlobalIssues, getUserRepos } from "../api";
import SearchIcon from "@mui/icons-material/SearchRounded";
import FilterListIcon from "@mui/icons-material/FilterListRounded";
import CloseIcon from "@mui/icons-material/CloseRounded";
import ContentCopyIcon from "@mui/icons-material/CopyAllRounded";
import OpenInNewIcon from "@mui/icons-material/OpenInNewRounded";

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

interface SelectedIssue {
  id: string;
  tool: string;
  category: string;
  severity: string;
  title: string;
  description: string;
  filePath: string;
  line: number | null;
  column: number | null;
  endLine: number | null;
  relatedFile: string | null;
  ruleId: string | null;
  repositoryId: string;
  repositoryName: string;
  repositoryFullName: string;
}

export default function Issues() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [repoFilter, setRepoFilter] = useState("");
  const [severityFilter, setSeverityFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [toolFilter, setToolFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedIssue, setSelectedIssue] = useState<SelectedIssue | null>(
    null,
  );

  // Fetch repos for filter dropdown
  const { data: repos } = useQuery({
    queryKey: ["repos", user?.id],
    queryFn: () => getUserRepos(user!.id),
    enabled: !!user?.id,
    staleTime: 60_000,
  });

  const { data, isLoading, error } = useQuery({
    queryKey: [
      "global-issues",
      repoFilter,
      severityFilter,
      categoryFilter,
      toolFilter,
      page,
    ],
    queryFn: () =>
      getGlobalIssues({
        repoId: repoFilter || undefined,
        severity: severityFilter || undefined,
        category: categoryFilter || undefined,
        tool: toolFilter || undefined,
        page,
      }),
    enabled: !!user?.id,
    staleTime: 30_000,
  });

  const issues = data?.issues ?? [];
  const filtered = search
    ? issues.filter(
        (i) =>
          i.title.toLowerCase().includes(search.toLowerCase()) ||
          i.filePath.toLowerCase().includes(search.toLowerCase()) ||
          i.repositoryName.toLowerCase().includes(search.toLowerCase()),
      )
    : issues;

  const activeFilters = [
    repoFilter,
    severityFilter,
    categoryFilter,
    toolFilter,
  ].filter(Boolean).length;

  const handleClearFilters = () => {
    setRepoFilter("");
    setSeverityFilter("");
    setCategoryFilter("");
    setToolFilter("");
    setSearch("");
    setPage(1);
  };

  return (
    <Box sx={{ p: { xs: 3, md: 4 }, minHeight: "100vh" }}>
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <Box sx={{ mb: 4 }}>
          <Typography
            sx={{
              fontFamily: '"Space Mono",monospace',
              fontSize: 26,
              fontWeight: 700,
              mb: 0.5,
            }}
          >
            Issues
          </Typography>
          <Typography sx={{ fontSize: 14, color: "text.secondary" }}>
            {data?.total !== undefined
              ? `${data.total.toLocaleString()} issues across all repositories`
              : "All issues across your repositories"}
          </Typography>
        </Box>
      </motion.div>

      {/* Filters */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1 }}
      >
        <Box
          sx={{
            bgcolor: "background.paper",
            border: "1px solid",
            borderColor: "divider",
            borderRadius: 2,
            p: 2.5,
            mb: 3,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}>
            <FilterListIcon sx={{ fontSize: 15, color: "text.disabled" }} />
            <Typography
              sx={{
                fontFamily: '"Space Mono",monospace',
                fontSize: 11,
                color: "text.disabled",
                textTransform: "uppercase",
                letterSpacing: ".08em",
              }}
            >
              Filters
            </Typography>
            {activeFilters > 0 && (
              <Chip
                label={`${activeFilters} active`}
                size="small"
                onDelete={handleClearFilters}
                sx={{
                  fontSize: 10,
                  height: 18,
                  bgcolor: "rgba(0,212,255,0.1)",
                  color: "primary.main",
                  border: "1px solid rgba(0,212,255,0.3)",
                }}
              />
            )}
          </Box>
          <Grid container spacing={2}>
            <Grid item xs={12} md={3}>
              <TextField
                fullWidth
                size="small"
                placeholder="Search title or file…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon
                        sx={{ fontSize: 16, color: "text.disabled" }}
                      />
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>
            <Grid item xs={6} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel sx={{ fontSize: 13 }}>Repository</InputLabel>
                <Select
                  value={repoFilter}
                  label="Repository"
                  onChange={(e) => {
                    setRepoFilter(e.target.value);
                    setPage(1);
                  }}
                  sx={{ fontSize: 13 }}
                >
                  <MenuItem value="">All repos</MenuItem>
                  {repos?.map((r) => (
                    <MenuItem key={r.id} value={r.id} sx={{ fontSize: 13 }}>
                      {r.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={6} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel sx={{ fontSize: 13 }}>Severity</InputLabel>
                <Select
                  value={severityFilter}
                  label="Severity"
                  onChange={(e) => {
                    setSeverityFilter(e.target.value);
                    setPage(1);
                  }}
                  sx={{ fontSize: 13 }}
                >
                  <MenuItem value="">All</MenuItem>
                  {["critical", "high", "medium", "low"].map((s) => (
                    <MenuItem
                      key={s}
                      value={s}
                      sx={{ fontSize: 13, color: severityColor[s] }}
                    >
                      {s.charAt(0).toUpperCase() + s.slice(1)}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={6} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel sx={{ fontSize: 13 }}>Category</InputLabel>
                <Select
                  value={categoryFilter}
                  label="Category"
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setPage(1);
                  }}
                  sx={{ fontSize: 13 }}
                >
                  <MenuItem value="">All</MenuItem>
                  {Object.entries(categoryLabel).map(([val, label]) => (
                    <MenuItem key={val} value={val} sx={{ fontSize: 13 }}>
                      {label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={6} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel sx={{ fontSize: 13 }}>Tool</InputLabel>
                <Select
                  value={toolFilter}
                  label="Tool"
                  onChange={(e) => {
                    setToolFilter(e.target.value);
                    setPage(1);
                  }}
                  sx={{ fontSize: 13 }}
                >
                  <MenuItem value="">All tools</MenuItem>
                  {["eslint", "ruff", "semgrep", "gitleaks", "jscpd"].map(
                    (t) => (
                      <MenuItem key={t} value={t} sx={{ fontSize: 13 }}>
                        {t}
                      </MenuItem>
                    ),
                  )}
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </Box>
      </motion.div>

      {/* States */}
      {isLoading && (
        <Box sx={{ display: "flex", justifyContent: "center", py: 10 }}>
          <CircularProgress size={28} sx={{ color: "primary.main" }} />
        </Box>
      )}

      {error && <Alert severity="error">Failed to load issues.</Alert>}

      {!isLoading && issues.length === 0 && !error && (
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
            No issues found
          </Typography>
          <Typography sx={{ fontSize: 13, color: "text.disabled" }}>
            {activeFilters > 0
              ? "Try adjusting your filters"
              : "Run an analysis to start finding issues"}
          </Typography>
        </Box>
      )}

      {/* Issues list */}
      {!isLoading && filtered.length > 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          <Box
            sx={{
              bgcolor: "background.paper",
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 2,
              overflow: "hidden",
            }}
          >
            {/* Table header */}
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "100px 1fr 140px 100px 120px 80px",
                gap: 2,
                px: 2.5,
                py: 1.5,
                bgcolor: "rgba(255,255,255,0.02)",
                borderBottom: "1px solid",
                borderColor: "divider",
              }}
            >
              {[
                "Severity",
                "Issue",
                "Repository",
                "Category",
                "File",
                "Tool",
              ].map((h) => (
                <Typography
                  key={h}
                  sx={{
                    fontFamily: '"Space Mono",monospace',
                    fontSize: 10,
                    color: "text.disabled",
                    textTransform: "uppercase",
                    letterSpacing: ".08em",
                  }}
                >
                  {h}
                </Typography>
              ))}
            </Box>

            {/* Rows */}
            <AnimatePresence>
              {filtered.map((issue, i) => {
                const color = severityColor[issue.severity] ?? "#3d5570";
                return (
                  <motion.div
                    key={issue.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.2, delay: i * 0.02 }}
                  >
                    <Box
                      onClick={() => setSelectedIssue(issue)}
                      sx={{
                        display: "grid",
                        gridTemplateColumns: "100px 1fr 140px 100px 120px 80px",
                        gap: 2,
                        px: 2.5,
                        py: 1.8,
                        borderBottom: "1px solid",
                        borderColor: "divider",
                        cursor: "pointer",
                        transition: "all .15s",
                        "&:hover": { bgcolor: "rgba(255,255,255,0.02)" },
                        "&:last-of-type": { borderBottom: "none" },
                      }}
                    >
                      {/* Severity */}
                      <Box sx={{ display: "flex", alignItems: "center" }}>
                        <Chip
                          label={issue.severity}
                          size="small"
                          sx={{
                            fontFamily: '"Space Mono",monospace',
                            fontSize: 9,
                            height: 18,
                            bgcolor: `${color}18`,
                            color,
                            border: `1px solid ${color}40`,
                          }}
                        />
                      </Box>

                      {/* Title */}
                      <Box
                        sx={{
                          minWidth: 0,
                          display: "flex",
                          alignItems: "center",
                        }}
                      >
                        <Typography
                          sx={{
                            fontSize: 13,
                            fontWeight: 500,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {issue.title}
                        </Typography>
                      </Box>

                      {/* Repository */}
                      <Box
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(
                            `/repositories/${issue.repositoryId}/overview`,
                          );
                        }}
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          gap: 0.5,
                          "&:hover": {
                            "& .repo-name": { color: "primary.main" },
                          },
                        }}
                      >
                        <Typography
                          className="repo-name"
                          sx={{
                            fontSize: 12,
                            color: "text.secondary",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            transition: "color .15s",
                          }}
                        >
                          {issue.repositoryName}
                        </Typography>
                      </Box>

                      {/* Category */}
                      <Box sx={{ display: "flex", alignItems: "center" }}>
                        <Typography
                          sx={{ fontSize: 12, color: "text.disabled" }}
                        >
                          {categoryLabel[issue.category] ?? issue.category}
                        </Typography>
                      </Box>

                      {/* File */}
                      <Box sx={{ display: "flex", alignItems: "center" }}>
                        <Typography
                          sx={{
                            fontSize: 11,
                            color: "text.disabled",
                            fontFamily: '"Space Mono",monospace',
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {issue.filePath.split("/").pop()}
                          {issue.line ? `:${issue.line}` : ""}
                        </Typography>
                      </Box>

                      {/* Tool */}
                      <Box sx={{ display: "flex", alignItems: "center" }}>
                        <Chip
                          label={issue.tool}
                          size="small"
                          sx={{
                            fontSize: 9,
                            height: 18,
                            fontFamily: '"Space Mono",monospace',
                            bgcolor: "rgba(255,255,255,0.04)",
                            color: "text.disabled",
                            border: "1px solid rgba(255,255,255,0.08)",
                          }}
                        />
                      </Box>
                    </Box>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </Box>

          {/* Pagination */}
          {data && data.totalPages > 1 && (
            <Box sx={{ display: "flex", justifyContent: "center", mt: 3 }}>
              <Pagination
                count={data.totalPages}
                page={page}
                onChange={(_, p) => setPage(p)}
                sx={{
                  "& .MuiPaginationItem-root": {
                    fontFamily: '"Space Mono",monospace',
                    fontSize: 12,
                    color: "text.secondary",
                    "&.Mui-selected": {
                      bgcolor: "rgba(0,212,255,0.15)",
                      color: "primary.main",
                    },
                  },
                }}
              />
            </Box>
          )}
        </motion.div>
      )}

      {/* Issue detail drawer */}
      <Drawer
        anchor="right"
        open={!!selectedIssue}
        onClose={() => setSelectedIssue(null)}
        PaperProps={{
          sx: {
            width: { xs: "100%", sm: 500 },
            bgcolor: "background.default",
            borderLeft: "1px solid",
            borderColor: "divider",
          },
        }}
      >
        {selectedIssue && (
          <Box
            sx={{ display: "flex", flexDirection: "column", height: "100%" }}
          >
            {/* Drawer header */}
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
                <Box
                  sx={{ display: "flex", gap: 1, mb: 1.5, flexWrap: "wrap" }}
                >
                  <Chip
                    label={selectedIssue.severity.toUpperCase()}
                    size="small"
                    sx={{
                      fontFamily: '"Space Mono",monospace',
                      fontSize: 10,
                      fontWeight: 700,
                      bgcolor: `${severityColor[selectedIssue.severity]}18`,
                      color: severityColor[selectedIssue.severity],
                      border: `1px solid ${severityColor[selectedIssue.severity]}40`,
                    }}
                  />
                  <Chip
                    label={
                      categoryLabel[selectedIssue.category] ??
                      selectedIssue.category
                    }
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
                    label={selectedIssue.tool}
                    size="small"
                    sx={{
                      fontFamily: '"Space Mono",monospace',
                      fontSize: 10,
                      bgcolor: "rgba(255,255,255,0.04)",
                      color: "text.disabled",
                      border: "1px solid rgba(255,255,255,0.08)",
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
                  {selectedIssue.title}
                </Typography>
              </Box>
              <Box sx={{ display: "flex", gap: 0.5, flexShrink: 0 }}>
                <Tooltip title="Go to repository">
                  <IconButton
                    size="small"
                    onClick={() =>
                      navigate(
                        `/repositories/${selectedIssue.repositoryId}/analysis`,
                      )
                    }
                  >
                    <OpenInNewIcon
                      sx={{ fontSize: 16, color: "text.disabled" }}
                    />
                  </IconButton>
                </Tooltip>
                <IconButton size="small" onClick={() => setSelectedIssue(null)}>
                  <CloseIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </Box>
            </Box>

            {/* Drawer body */}
            <Box sx={{ flex: 1, overflowY: "auto", p: 3 }}>
              {/* Repository */}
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
                  Repository
                </Typography>
                <Box
                  onClick={() =>
                    navigate(
                      `/repositories/${selectedIssue.repositoryId}/overview`,
                    )
                  }
                  sx={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 0.5,
                    cursor: "pointer",
                    color: "primary.main",
                    "&:hover": { textDecoration: "underline" },
                  }}
                >
                  <Typography
                    sx={{ fontFamily: '"Space Mono",monospace', fontSize: 13 }}
                  >
                    {selectedIssue.repositoryFullName}
                  </Typography>
                </Box>
              </Box>

              <Divider sx={{ mb: 3 }} />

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
                  {selectedIssue.description}
                </Typography>
              </Box>

              <Divider sx={{ mb: 3 }} />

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
                    {selectedIssue.filePath}
                  </Typography>
                  <Tooltip title="Copy path">
                    <IconButton
                      size="small"
                      onClick={() =>
                        navigator.clipboard.writeText(selectedIssue.filePath)
                      }
                      sx={{ ml: 1, flexShrink: 0 }}
                    >
                      <ContentCopyIcon
                        sx={{ fontSize: 13, color: "text.disabled" }}
                      />
                    </IconButton>
                  </Tooltip>
                </Box>
                {selectedIssue.line && (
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
                        {selectedIssue.line}
                      </Typography>
                    </Box>
                    {selectedIssue.column && (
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
                          {selectedIssue.column}
                        </Typography>
                      </Box>
                    )}
                    {selectedIssue.endLine &&
                      selectedIssue.endLine !== selectedIssue.line && (
                        <Box>
                          <Typography
                            sx={{
                              fontSize: 11,
                              color: "text.disabled",
                              mb: 0.5,
                            }}
                          >
                            End Line
                          </Typography>
                          <Typography
                            sx={{
                              fontFamily: '"Space Mono",monospace',
                              fontSize: 13,
                            }}
                          >
                            {selectedIssue.endLine}
                          </Typography>
                        </Box>
                      )}
                  </Box>
                )}
              </Box>

              {/* Rule ID */}
              {selectedIssue.ruleId && (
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
                      label={selectedIssue.ruleId}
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
    </Box>
  );
}
