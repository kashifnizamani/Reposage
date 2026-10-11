import { Box } from "@mui/material";

interface Props {
  snippet: string;
  startLine: number;
  /** Lines to highlight (the flagged issue lines). */
  highlightFrom?: number | null;
  highlightTo?: number | null;
  maxHeight?: number;
}

/** Read-only code viewer with line numbers; highlights the flagged lines. */
export default function CodeSnippet({
  snippet,
  startLine,
  highlightFrom,
  highlightTo,
  maxHeight = 320,
}: Props) {
  const lines = snippet.split("\n");
  const from = highlightFrom ?? -1;
  const to = Math.max(highlightTo ?? from, from);

  return (
    <Box
      sx={{
        fontFamily: '"Space Mono",monospace',
        fontSize: 11.5,
        lineHeight: 1.7,
        bgcolor: "#0b1320",
        border: "1px solid #1e2d3d",
        borderRadius: 1.5,
        overflow: "auto",
        maxHeight,
      }}
    >
      {lines.map((text, i) => {
        const n = startLine + i;
        const flagged = n >= from && n <= to;
        return (
          <Box
            key={n}
            sx={{
              display: "flex",
              bgcolor: flagged ? "rgba(255,140,66,0.14)" : "transparent",
              borderLeft: "3px solid",
              borderColor: flagged ? "#ff8c42" : "transparent",
            }}
          >
            <Box
              component="span"
              sx={{
                width: 48,
                flexShrink: 0,
                textAlign: "right",
                pr: 1.5,
                color: "#3d5570",
                userSelect: "none",
              }}
            >
              {n}
            </Box>
            <Box
              component="span"
              sx={{
                whiteSpace: "pre",
                color: flagged ? "#ffd7b8" : "#c7d4e2",
                pr: 2,
              }}
            >
              {text || " "}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}
