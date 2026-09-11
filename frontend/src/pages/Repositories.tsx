import {
  Box,
  Typography,
  Grid,
  TextField,
  InputAdornment,
  CircularProgress,
  Alert,
  Chip,
  Button,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/SearchRounded";
import AddIcon from "@mui/icons-material/AddRounded";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { motion } from "framer-motion";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import { getUserRepos, getRepoDetail } from "../api";
import RepoCard from "../components/repos/RepoCard";
import type { RepoDetail } from "../types";

export default function Repositories() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [langFilter, setLangFilter] = useState<string | null>(null);

  const {
    data: repos,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["repos", user?.id],
    queryFn: () => getUserRepos(user!.id),
    enabled: !!user?.id,
    staleTime: 60_000,
  });

  const detailQueries = useQuery({
    queryKey: ["repoDetails", repos?.map((r) => r.id)],
    queryFn: async (): Promise<RepoDetail[]> => {
      if (!repos) return [];
      const details = await Promise.allSettled(
        repos.map((r) => getRepoDetail(r.id)),
      );
      return details
        .filter(
          (d): d is PromiseFulfilledResult<RepoDetail> =>
            d.status === "fulfilled",
        )
        .map((d) => d.value);
    },
    enabled: !!repos && repos.length > 0,
    staleTime: 30_000,
  });

  const repoDetails = detailQueries.data ?? [];

  // Unique languages for filter chips
  const languages = [
    ...new Set(repoDetails.map((r) => r.language).filter(Boolean)),
  ];

  const filtered = repoDetails.filter((r) => {
    const matchSearch =
      r.name.toLowerCase().includes(search.toLowerCase()) ||
      r.language?.toLowerCase().includes(search.toLowerCase());
    const matchLang = langFilter ? r.language === langFilter : true;
    return matchSearch && matchLang;
  });

  return (
    <Box sx={{ p: { xs: 3, md: 4 } }}>
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            mb: 4,
            flexWrap: "wrap",
            gap: 2,
          }}
        >
          <Box>
            <Typography
              sx={{
                fontFamily: '"Space Mono",monospace',
                fontSize: 26,
                fontWeight: 700,
                mb: 0.5,
              }}
            >
              Repositories
            </Typography>
            <Typography sx={{ fontSize: 14, color: "text.secondary" }}>
              {repoDetails.length} repositories tracked
            </Typography>
          </Box>
          <Button
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={() => navigate("/analyze")}
            sx={{
              fontFamily: '"Space Mono",monospace',
              fontSize: 12,
              textTransform: "none",
            }}
          >
            Add Repository
          </Button>
        </Box>
      </motion.div>

      {/* Search + language filter */}
      <Box
        sx={{
          display: "flex",
          gap: 2,
          mb: 3,
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        <TextField
          placeholder="Search by name or language…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          size="small"
          sx={{ width: { xs: "100%", md: 300 } }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon sx={{ color: "text.disabled", fontSize: 17 }} />
              </InputAdornment>
            ),
          }}
        />
        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
          <Chip
            label="All"
            size="small"
            onClick={() => setLangFilter(null)}
            sx={{
              fontSize: 11,
              cursor: "pointer",
              bgcolor: !langFilter ? "rgba(0,212,255,0.15)" : "transparent",
              color: !langFilter ? "primary.main" : "text.disabled",
              border: "1px solid",
              borderColor: !langFilter ? "rgba(0,212,255,0.4)" : "divider",
            }}
          />
          {languages.map((lang) => (
            <Chip
              key={lang}
              label={lang}
              size="small"
              onClick={() => setLangFilter(lang === langFilter ? null : lang)}
              sx={{
                fontSize: 11,
                cursor: "pointer",
                bgcolor:
                  langFilter === lang ? "rgba(0,212,255,0.15)" : "transparent",
                color: langFilter === lang ? "primary.main" : "text.disabled",
                border: "1px solid",
                borderColor:
                  langFilter === lang ? "rgba(0,212,255,0.4)" : "divider",
              }}
            />
          ))}
        </Box>
      </Box>

      {/* States */}
      {(isLoading || detailQueries.isLoading) && (
        <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
          <CircularProgress size={32} sx={{ color: "primary.main" }} />
        </Box>
      )}

      {error && <Alert severity="error">Failed to load repositories.</Alert>}

      {!isLoading && repoDetails.length === 0 && !error && (
        <Box
          sx={{
            textAlign: "center",
            py: 10,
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
            No repositories yet
          </Typography>
          <Typography sx={{ fontSize: 13, color: "text.disabled", mb: 3 }}>
            Add a repository to get started
          </Typography>
          <Button
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={() => navigate("/analyze")}
          >
            Add Repository
          </Button>
        </Box>
      )}

      <Grid container spacing={2}>
        {filtered.map((repo, i) => (
          <Grid item xs={12} sm={6} md={4} key={repo.id}>
            <RepoCard repo={repo} index={i} />
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}
