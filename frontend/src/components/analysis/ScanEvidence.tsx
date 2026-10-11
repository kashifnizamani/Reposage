import { Alert, Box, Typography, Chip, Link } from "@mui/material";
import type { ScanMetadata } from "../../types";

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
      {metadata?.categoryScores && (
        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 1 }}>
          {Object.entries(metadata.categoryScores).map(([category, score]) => (
            <Chip
              key={category}
              label={`${category.replace("_", " ")}: ${score}/100`}
              size="small"
            />
          ))}
        </Box>
      )}
      {metadata?.versions && (
        <details style={{ marginBottom: 8 }}>
          <summary>Scanner versions and rules</summary>
          <Typography variant="caption">
            {Object.entries(metadata.versions)
              .map(([tool, version]) => `${tool}: ${version}`)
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
