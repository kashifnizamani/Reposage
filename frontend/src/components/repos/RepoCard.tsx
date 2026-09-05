import { Box, Typography, Chip } from "@mui/material";
import StarIcon from "@mui/icons-material/StarRounded";
import ForkIcon from "@mui/icons-material/CallSplitRounded";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import type { RepoDetail } from "../../types";

function healthColor(score: number | null): string {
  if (score === null) return "#3d5570";
  if (score >= 75) return "#00ff88";
  if (score >= 50) return "#ffb340";
  return "#ff4455";
}

function healthGradeBg(score: number | null): string {
  if (score === null) return "rgba(61,85,112,0.15)";
  if (score >= 75) return "rgba(0,255,136,0.1)";
  if (score >= 50) return "rgba(255,179,64,0.1)";
  return "rgba(255,68,85,0.1)";
}

interface Props {
  repo: RepoDetail;
  index: number;
}

export default function RepoCard({ repo, index }: Props) {
  const navigate = useNavigate();
  const color = healthColor(repo.healthScore);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: index * 0.06 }}
      whileHover={{ y: -3 }}
    >
      <Box
        onClick={() => navigate(`/repositories/${repo.id}`)}
        sx={{
          bgcolor: "background.paper",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 2,
          p: 2.5,
          cursor: "pointer",
          transition: "border-color .2s",
          position: "relative",
          overflow: "hidden",
          "&:hover": { borderColor: "rgba(0,212,255,0.3)" },
          "&::before": {
            content: '""',
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: "2px",
            background: color,
            opacity: repo.healthScore !== null ? 1 : 0,
            transition: "opacity .2s",
          },
        }}
      >
        {/* Header */}

        {repo.isExternal && (
          <Chip
            label="External"
            size="small"
            sx={{
              fontSize: 9,
              height: 18,
              bgcolor: "rgba(255,179,64,0.1)",
              color: "#ffb340",
              border: "1px solid rgba(255,179,64,0.25)",
              fontFamily: '"Space Mono",monospace',
            }}
          />
        )}
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            mb: 1.5,
          }}
        >
          <Box sx={{ flex: 1, minWidth: 0, pr: 1 }}>
            <Typography
              sx={{
                fontFamily: '"Space Mono",monospace',
                fontSize: 13,
                fontWeight: 700,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {repo.name}
            </Typography>
            <Typography sx={{ fontSize: 11, color: "text.disabled", mt: 0.3 }}>
              {repo.fullName}
            </Typography>
          </Box>

          {/* Health score badge */}
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              bgcolor: healthGradeBg(repo.healthScore),
              border: `1px solid ${color}44`,
              borderRadius: 1.5,
              px: 1.2,
              py: 0.6,
              flexShrink: 0,
            }}
          >
            <Typography
              sx={{
                fontFamily: '"Space Mono",monospace',
                fontSize: 16,
                fontWeight: 700,
                color,
                lineHeight: 1,
              }}
            >
              {repo.healthScore ?? "—"}
            </Typography>
            <Typography
              sx={{
                fontSize: 9,
                color,
                letterSpacing: ".08em",
                textTransform: "uppercase",
                mt: 0.2,
              }}
            >
              score
            </Typography>
          </Box>
        </Box>

        {/* Language */}
        {repo.language && (
          <Chip
            label={repo.language}
            size="small"
            sx={{
              mb: 1.5,
              height: 18,
              bgcolor: "rgba(0,212,255,0.08)",
              color: "primary.main",
              border: "1px solid rgba(0,212,255,0.2)",
              fontFamily: '"Space Mono",monospace',
              fontSize: 10,
            }}
          />
        )}

        {/* Stats */}
        <Box sx={{ display: "flex", gap: 2, alignItems: "center" }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.4 }}>
            <StarIcon sx={{ fontSize: 13, color: "#ffb340" }} />
            <Typography
              sx={{
                fontSize: 12,
                color: "text.secondary",
                fontFamily: '"Space Mono",monospace',
              }}
            >
              {repo.stars.toLocaleString()}
            </Typography>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.4 }}>
            <ForkIcon sx={{ fontSize: 13, color: "text.disabled" }} />
            <Typography
              sx={{
                fontSize: 12,
                color: "text.secondary",
                fontFamily: '"Space Mono",monospace',
              }}
            >
              {repo.forks.toLocaleString()}
            </Typography>
          </Box>
          {repo.lastAnalyzed && (
            <Typography
              sx={{ fontSize: 11, color: "text.disabled", ml: "auto" }}
            >
              {new Date(repo.lastAnalyzed).toLocaleDateString()}
            </Typography>
          )}
        </Box>
      </Box>
    </motion.div>
  );
}
