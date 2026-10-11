CREATE TABLE "AnalysisJobRecord" (
  "id" TEXT PRIMARY KEY, "status" TEXT NOT NULL DEFAULT 'pending', "step" TEXT NOT NULL,
  "repositoryId" TEXT, "payload" JSONB NOT NULL, "result" JSONB, "error" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "completedAt" TIMESTAMP(3)
);
CREATE INDEX "AnalysisJobRecord_status_createdAt_idx" ON "AnalysisJobRecord"("status", "createdAt");
