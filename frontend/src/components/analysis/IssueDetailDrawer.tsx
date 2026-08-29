import {
  Drawer,
  Box,
  Typography,
  Chip,
  IconButton,
  Divider,
  Tooltip,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import type { RepoIssue } from "../../types";

interface Props {
  issue: RepoIssue | null;
  onClose: () => void;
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

export default function IssueDetailDrawer({ issue, onClose }: Props) {
  const copy = (text: string) => navigator.clipboard.writeText(text);

  return (
    <Drawer
      anchor="right"
      open={!!issue}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: { xs: "100%", sm: 480 },
          bgcolor: "background.default",
          borderLeft: "1px solid",
          borderColor: "divider",
          p: 0,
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
              pb: 2,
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
            <IconButton onClick={onClose} size="small" sx={{ flexShrink: 0 }}>
              <CloseIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Box>

          {/* Body */}
          <Box sx={{ flex: 1, overflowY: "auto", p: 3 }}>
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

              {/* File path */}
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  bgcolor: "rgba(0,0,0,0.3)",
                  borderRadius: 1,
                  px: 1.5,
                  py: 1,
                  mb: 1,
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
                    onClick={() => copy(issue.filePath)}
                    sx={{ ml: 1, flexShrink: 0 }}
                  >
                    <ContentCopyIcon
                      sx={{ fontSize: 13, color: "text.disabled" }}
                    />
                  </IconButton>
                </Tooltip>
              </Box>

              {/* Line/column */}
              {issue.line && (
                <Box sx={{ display: "flex", gap: 2 }}>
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
                        color: "text.primary",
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
                          color: "text.primary",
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
                          color: "text.primary",
                        }}
                      >
                        {issue.endLine}
                      </Typography>
                    </Box>
                  )}
                </Box>
              )}
            </Box>

            {/* Related file */}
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

            {/* Rule ID */}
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
