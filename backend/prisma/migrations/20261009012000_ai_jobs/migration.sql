CREATE TABLE "AiGenerationJob" (
  "id" TEXT PRIMARY KEY, "reportId" TEXT NOT NULL, "repositoryId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "AiGenerationJob_reportId_key" ON "AiGenerationJob"("reportId");
CREATE INDEX "AiGenerationJob_status_createdAt_idx" ON "AiGenerationJob"("status", "createdAt");
