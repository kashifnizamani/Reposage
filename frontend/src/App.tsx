import { lazy, Suspense } from "react";
import { CircularProgress, Box } from "@mui/material";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import AppLayout from "./components/layout/AppLayout";
import ProtectedRoute from "./components/common/ProtectedRoute";
const Landing = lazy(() => import("./pages/Landing"));
const AuthCallback = lazy(() => import("./pages/AuthCallback"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const RepoDetail = lazy(() => import("./pages/RepoDetail"));
const RepoAnalysis = lazy(() => import("./pages/RepoAnalysis"));
const RepoAiSummary = lazy(() => import("./pages/RepoAiSummary"));
const RepoChat = lazy(() => import("./pages/RepoChat"));
const Analyze = lazy(() => import("./pages/Analyze"));
const Repositories = lazy(() => import("./pages/Repositories"));
const RepoOverview = lazy(() => import("./pages/RepoOverview"));
const RepoHistory = lazy(() => import("./pages/RepoHistory"));
const Issues = lazy(() => import("./pages/Issues"));
const Labelling = lazy(() => import("./pages/Labelling"));

export default function App() {
  return (
    <BrowserRouter>
      <Suspense
        fallback={
          <Box sx={{ p: 4 }}>
            <CircularProgress />
          </Box>
        }
      >
        <AnimatePresence mode="wait">
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/repositories" element={<Repositories />} />
              <Route path="/issues" element={<Issues />} />
              <Route path="/analyze" element={<Analyze />} />
              <Route path="/research/labelling" element={<Labelling />} />

              <Route path="/repositories/:repoId" element={<RepoDetail />}>
                <Route index element={<Navigate to="overview" replace />} />
                <Route path="overview" element={<RepoOverview />} />
                <Route path="analysis" element={<RepoAnalysis />} />
                <Route path="summary" element={<RepoAiSummary />} />
                <Route path="chat" element={<RepoChat />} />
                <Route path="history" element={<RepoHistory />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AnimatePresence>
      </Suspense>
    </BrowserRouter>
  );
}
