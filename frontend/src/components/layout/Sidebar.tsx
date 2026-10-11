import { useNavigate, useLocation } from "react-router-dom";
import { Box, Typography, Avatar, Tooltip, IconButton } from "@mui/material";
import DashboardIcon from "@mui/icons-material/GridViewRounded";
import RepoIcon from "@mui/icons-material/AccountTreeRounded";
import LogoutIcon from "@mui/icons-material/LogoutRounded";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { getResearchStatus } from "../../api";
import { useAuth } from "../../context/AuthContext";
import AnalyzeIcon from "@mui/icons-material/ManageSearchRounded";
import SearchIcon from "@mui/icons-material/SearchRounded";
import BugReportIcon from "@mui/icons-material/BugReportRounded";
import LabellingIcon from "@mui/icons-material/FactCheckRounded";

const NAV = [
  {
    label: "Dashboard",
    icon: <DashboardIcon sx={{ fontSize: 17 }} />,
    path: "/dashboard",
  },
  {
    label: "Repositories",
    icon: <RepoIcon sx={{ fontSize: 17 }} />,
    path: "/repositories",
  },
  {
    label: "Issues",
    icon: <BugReportIcon sx={{ fontSize: 17 }} />,
    path: "/issues",
  },
  {
    label: "Analyze",
    icon: <SearchIcon sx={{ fontSize: 17 }} />,
    path: "/analyze",
  },
  {
    label: "Labelling",
    icon: <LabellingIcon sx={{ fontSize: 17 }} />,
    path: "/research/labelling",
  },
];

export default function Sidebar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // The Labelling page is an internal research tool: only shown when the
  // backend runs with RESEARCH_MODE=true.
  const { data: research } = useQuery({
    queryKey: ["research-status"],
    queryFn: getResearchStatus,
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const navItems = NAV.filter(
    (item) => item.path !== "/research/labelling" || research?.enabled,
  );

  return (
    <Box
      component={motion.div}
      initial={{ x: -20, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.3 }}
      sx={{
        width: 220,
        flexShrink: 0,
        bgcolor: "background.paper",
        borderRight: "1px solid",
        borderColor: "divider",
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        position: "sticky",
        top: 0,
      }}
    >
      {/* Logo */}
      <Box
        sx={{
          p: "22px 20px 18px",
          borderBottom: "1px solid",
          borderColor: "divider",
          mb: 1,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.2 }}>
          <Box
            sx={{
              width: 32,
              height: 32,
              background: "linear-gradient(135deg, #00d4ff, #a855f7)",
              borderRadius: "8px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: '"Space Mono", monospace',
              fontSize: 13,
              fontWeight: 700,
              color: "#000",
            }}
          >
            RS
          </Box>
          <Box>
            <Typography
              sx={{
                fontFamily: '"Space Mono", monospace',
                fontSize: 13,
                fontWeight: 700,
                lineHeight: 1.2,
              }}
            >
              RepoSage
            </Typography>
            <Typography
              sx={{
                fontSize: 10,
                color: "text.disabled",
                letterSpacing: ".1em",
                textTransform: "uppercase",
              }}
            >
              AI-Powered Health
            </Typography>
          </Box>
        </Box>
      </Box>

      {/* Nav */}
      <Box sx={{ px: 1.5, flex: 1, pt: 0.5 }}>
        {navItems.map((item) => {
          const active =
            pathname === item.path || pathname.startsWith(item.path + "/");
          return (
            <Box
              key={item.path}
              component={motion.div}
              whileHover={{ x: 2 }}
              onClick={() => navigate(item.path)}
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1.2,
                px: 1.5,
                py: 1.1,
                borderRadius: "9px",
                cursor: "pointer",
                mb: 0.5,
                fontSize: 13.5,
                fontWeight: 500,
                color: active ? "primary.main" : "text.secondary",
                bgcolor: active ? "rgba(0,212,255,0.08)" : "transparent",
                border: "1px solid",
                borderColor: active ? "rgba(0,212,255,0.2)" : "transparent",
                transition: "all .15s",
                "&:hover": {
                  bgcolor: active
                    ? "rgba(0,212,255,0.08)"
                    : "rgba(255,255,255,0.03)",
                  color: "text.primary",
                },
              }}
            >
              <Box
                sx={{
                  color: active ? "primary.main" : "text.disabled",
                  display: "flex",
                }}
              >
                {item.icon}
              </Box>
              {item.label}
            </Box>
          );
        })}
      </Box>

      {/* User */}
      <Box
        sx={{
          p: "12px 16px 0",
          borderTop: "1px solid",
          borderColor: "divider",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.2 }}>
          <Avatar
            src={user?.avatarUrl ?? undefined}
            sx={{
              width: 32,
              height: 32,
              fontSize: 12,
              fontFamily: '"Space Mono",monospace',
              bgcolor: "#1e2d3d",
            }}
          >
            {user?.username?.[0]?.toUpperCase()}
          </Avatar>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography
              sx={{
                fontSize: 13,
                fontWeight: 600,
                lineHeight: 1.2,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {user?.username}
            </Typography>
            <Typography sx={{ fontSize: 11, color: "text.disabled" }}>
              GitHub
            </Typography>
          </Box>
          <Tooltip title="Sign out">
            <IconButton
              size="small"
              onClick={logout}
              sx={{
                color: "text.disabled",
                "&:hover": {
                  color: "error.main",
                  bgcolor: "rgba(255,68,85,0.1)",
                },
              }}
            >
              <LogoutIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>
    </Box>
  );
}
