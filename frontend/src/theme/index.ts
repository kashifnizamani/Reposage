import type {} from "@mui/x-data-grid/themeAugmentation";
import { createTheme } from "@mui/material/styles";

export const theme = createTheme({
  palette: {
    mode: "dark",
    background: {
      default: "#080c10",
      paper: "#0d1219",
    },
    primary: {
      main: "#00d4ff",
      dark: "#0099bb",
      contrastText: "#000",
    },
    secondary: {
      main: "#a855f7",
    },
    success: {
      main: "#00ff88",
    },
    warning: {
      main: "#ffb340",
    },
    error: {
      main: "#ff4455",
    },
    text: {
      primary: "#e2eaf4",
      secondary: "#7a9ab8",
      disabled: "#3d5570",
    },
    divider: "#1e2d3d",
  },
  typography: {
    fontFamily: '"DM Sans", sans-serif',
    h1: { fontFamily: '"Space Mono", monospace', fontWeight: 700 },
    h2: { fontFamily: '"Space Mono", monospace', fontWeight: 700 },
    h3: { fontFamily: '"Space Mono", monospace', fontWeight: 700 },
    h4: { fontFamily: '"Space Mono", monospace', fontWeight: 700 },
    h5: { fontFamily: '"Space Mono", monospace', fontWeight: 700 },
    h6: { fontFamily: '"Space Mono", monospace', fontWeight: 700 },
    button: {
      fontFamily: '"DM Sans", sans-serif',
      fontWeight: 600,
      textTransform: "none",
    },
  },
  shape: { borderRadius: 10 },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          scrollbarWidth: "thin",
          scrollbarColor: "#253545 #0d1219",
          "&::-webkit-scrollbar": { width: 5 },
          "&::-webkit-scrollbar-track": { background: "#0d1219" },
          "&::-webkit-scrollbar-thumb": {
            background: "#253545",
            borderRadius: 3,
          },
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: "none",
          border: "1px solid #1e2d3d",
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          backgroundImage: "none",
          backgroundColor: "#0d1219",
          border: "1px solid #1e2d3d",
          transition: "border-color .2s",
          "&:hover": { borderColor: "#253545" },
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: { borderRadius: 8, fontWeight: 600 },
        containedPrimary: {
          background: "linear-gradient(135deg, #00d4ff, #0099bb)",
          color: "#000",
          "&:hover": {
            background: "linear-gradient(135deg, #33ddff, #00aad4)",
          },
        },
        outlinedPrimary: {
          borderColor: "#00d4ff44",
          color: "#00d4ff",
          "&:hover": { borderColor: "#00d4ff", background: "#00d4ff11" },
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { fontFamily: '"Space Mono", monospace', fontSize: 11 },
      },
    },
    MuiTextField: {
      styleOverrides: {
        root: {
          "& .MuiOutlinedInput-root": {
            "& fieldset": { borderColor: "#1e2d3d" },
            "&:hover fieldset": { borderColor: "#253545" },
            "&.Mui-focused fieldset": { borderColor: "#00d4ff" },
          },
        },
      },
    },
    MuiLinearProgress: {
      styleOverrides: {
        root: { borderRadius: 4, backgroundColor: "#161e28" },
      },
    },
    MuiDataGrid: {
      styleOverrides: {
        root: {
          border: "1px solid #1e2d3d",
          "& .MuiDataGrid-columnHeaders": {
            background: "#111820",
            borderBottom: "1px solid #1e2d3d",
          },
          "& .MuiDataGrid-row:hover": { background: "#111820" },
          "& .MuiDataGrid-cell": { borderBottom: "1px solid #1a2535" },
        },
      },
    },
  },
});
