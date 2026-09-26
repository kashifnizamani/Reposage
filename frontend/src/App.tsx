import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import AppLayout from "./components/layout/AppLayout";
import ProtectedRoute from "./components/common/ProtectedRoute";
import Landing from "./pages/Landing";
import AuthCallback from "./pages/AuthCallback";
import Dashboard from "./pages/Dashboard";
import RepoDetail from "./pages/RepoDetail";
import RepoAnalysis from "./pages/RepoAnalysis";
import RepoAiSummary from "./pages/RepoAiSummary";
import RepoChat from "./pages/RepoChat";
import Analyze from "./pages/Analyze";
import Repositories from "./pages/Repositories";
import RepoOverview from "./pages/RepoOverview";
import RepoHistory from "./pages/RepoHistory";
import Issues from "./pages/Issues";

export default function App() {
  return (
    <BrowserRouter>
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
    </BrowserRouter>
  );
}
