import { Alert, Box, Typography, Chip, Link, Tooltip } from "@mui/material";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import type { ScanMetadata } from "../../types";

/** What each category covers, which tools feed it, and its cap (if any). */
const CATEGORIES: {
  key: string;
  label: string;
  tools: string[];
  about: string;
  /** Secrets only: any leaked secret limits the score (see health-score rules). */
  cap?: number;
}[] = [
  {
    key: "security",
    label: "Security",
    tools: ["semgrep"],
    about: "Security problems found by Semgrep (OWASP Top 10 rules).",
  },
  {
    key: "secrets",
    label: "Secrets",
    tools: ["gitleaks"],
    about:
      "Passwords, API keys and tokens written in the code, found by Gitleaks.",
    cap: 69,
  },
  {
    key: "code_quality",
    label: "Code quality",
    tools: ["eslint", "ruff"],
    about:
      "Bug-prone patterns and clean-up issues found by ESLint (JavaScript/TypeScript) and Ruff (Python).",
  },
  {
    key: "duplication",
    label: "Duplication",
    tools: ["jscpd"],
    about: "Copy-pasted blocks of code found by JSCPD.",
  },
];

/** Same grade boundaries as the overall health score. */
function gradeOf(score: number) {
  if (score >= 90) return { grade: "A", color: "#22c55e" };
  if (score >= 75) return { grade: "B", color: "#84cc16" };
  if (score >= 60) return { grade: "C", color: "#eab308" };
  if (score >= 40) return { grade: "D", color: "#f97316" };
  return { grade: "F", color: "#ef4444" };
}

/** "ruff ruff 0.17.0" → "ruff 0.17.0" (some tools print their own name). */
function cleanVersion(tool: string, version: string) {
  return version.replace(new RegExp(`^${tool}\\s+`, "i"), "");
}

export default function ScanEvidence({
  fullName,
  commitSha,
  linesOfCode,
  metadata,
}: {
  fullName: string;
  commitSha?: string | null;
  linesOfCode?: number | null;
  metadata?: ScanMetadata | null;
}) {
  const failed =
    metadata?.complete === false ? (metadata.failedTools ?? []) : [];
  const failedTools = new Set(failed.map((f) => f.tool));
  const scores = metadata?.categoryScores as Record<string, number> | undefined;

  return (
    <Box sx={{ mb: 3 }}>
      {metadata?.complete === false && (
        <Alert severity="warning" sx={{ mb: 1.5 }}>
          <strong>Incomplete scan.</strong>{" "}
          {failed.length
            ? `${failed.map((f) => f.tool).join(", ")} could not run, so ${
                failed.length === 1 ? "its category is" : "their categories are"
              } missing from this health score. Run the analysis again to get the full picture.`
            : "Some scanners could not run, so this health score may be incomplete."}
          {failed.length > 0 && (
            <Typography
              variant="caption"
              component="div"
              sx={{ mt: 0.5, opacity: 0.8 }}
            >
              {failed.map((f) => `${f.tool}: ${f.reason}`).join(" · ")}
            </Typography>
          )}
        </Alert>
      )}
      <Typography variant="body2" sx={{ mb: 1 }}>
        {commitSha ? (
          <Link
            href={`https://github.com/${fullName}/commit/${commitSha}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Commit {commitSha.slice(0, 8)}
          </Link>
        ) : (
          "Commit unavailable for this older report"
        )}
        {linesOfCode != null &&
          ` · ${linesOfCode.toLocaleString()} non-empty source lines`}
        {metadata && ` · ${(metadata.durationMs / 1000).toFixed(1)} seconds`}
      </Typography>
      {(metadata?.codeQualityCoverage?.notChecked?.length ?? 0) > 0 && (
        <Alert severity="info" sx={{ mb: 1.5 }}>
          Code quality (style and bug-prone patterns) is checked for
          JavaScript/TypeScript and Python. This repository also contains{" "}
          {metadata!
            .codeQualityCoverage!.notChecked.map(
              (l) => `${l.language} (${l.files} files)`,
            )
            .join(", ")}
          , which is checked for security, secrets and duplication only.
        </Alert>
      )}

      {scores && (
        <Box sx={{ mb: 1.5 }}>
          <Box
            sx={{ display: "flex", alignItems: "center", gap: 0.5, mb: 0.75 }}
          >
            <Typography
              sx={{
                fontFamily: '"Space Mono",monospace',
                fontSize: 11,
                letterSpacing: ".06em",
                textTransform: "uppercase",
                color: "text.secondary",
              }}
            >
              Score by category
            </Typography>
            <Tooltip
              arrow
              title="Each category is scored on its own with the same formula as the health score, so you can see where the problems are. The overall health score combines ALL issues, so it is not the average of these."
            >
              <InfoOutlinedIcon
                sx={{ fontSize: 14, color: "text.secondary", cursor: "help" }}
              />
            </Tooltip>
          </Box>

          <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
            {CATEGORIES.filter((c) => c.key in scores).map((category) => {
              const score = scores[category.key];
              const toolsFailed = category.tools.filter((t) =>
                failedTools.has(t),
              );
              // Every tool of this category failed → the score means "not measured"
              const notScanned =
                toolsFailed.length > 0 &&
                category.tools.every(
                  (t) =>
                    failedTools.has(t) || !(metadata?.tools ?? []).includes(t),
                );
              const partial = toolsFailed.length > 0 && !notScanned;
              const { grade, color } = gradeOf(score);
              const capped =
                category.cap && score < 100
                  ? ` At least one secret was found, so this score can never be higher than ${category.cap}, however few there are.`
                  : "";
              const tooltip = notScanned
                ? `${category.about} Not measured: ${toolsFailed.join(", ")} could not run.`
                : `${category.about}${capped}${
                    partial
                      ? ` Partial: ${toolsFailed.join(", ")} could not run.`
                      : ""
                  }`;

              return (
                <Tooltip key={category.key} arrow title={tooltip}>
                  <Chip
                    size="small"
                    label={
                      notScanned
                        ? `${category.label}: not scanned`
                        : `${category.label}: ${score}/100 · ${grade}${partial ? " (partial)" : ""}`
                    }
                    sx={{
                      fontFamily: '"Space Mono",monospace',
                      fontSize: 11,
                      cursor: "help",
                      color: notScanned ? "text.secondary" : color,
                      bgcolor: notScanned ? "transparent" : `${color}1a`,
                      border: "1px solid",
                      borderColor: notScanned ? "divider" : `${color}66`,
                      borderStyle: notScanned ? "dashed" : "solid",
                    }}
                  />
                </Tooltip>
              );
            })}
          </Box>
        </Box>
      )}

      {metadata?.versions && (
        <details style={{ marginBottom: 8 }}>
          <summary>Scanner versions and rules</summary>
          <Typography variant="caption">
            {Object.entries(metadata.versions)
              .map(
                ([tool, version]) =>
                  `${tool}: ${cleanVersion(tool, String(version))}`,
              )
              .join(" · ")}
            <br />
            {Object.entries(metadata.rulesets ?? {})
              .map(([tool, rules]) => `${tool}: ${rules}`)
              .join(" · ")}
          </Typography>
        </details>
      )}
      <Typography variant="caption" color="text.secondary">
        Analysis-based health estimate. {metadata?.limitations?.join(" ")}
      </Typography>
    </Box>
  );
}
