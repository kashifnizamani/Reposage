-- ============================================================================
-- Batch 2: data integrity
--  1. Issue.severityRank  -> correct DB sorting (critical > high > medium > low)
--  2. Issue.fingerprint   -> stable issue identity for the analysis diff
--  3. HealthScore.reportId -> link each score to the report that produced it
--  4. Helpful indexes
-- Existing data is backfilled, nothing is deleted.
-- ============================================================================

-- AlterTable: Issue
ALTER TABLE "Issue" ADD COLUMN     "severityRank" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "fingerprint" TEXT;

-- Backfill severityRank for existing issues
UPDATE "Issue"
SET "severityRank" = CASE "severity"
    WHEN 'critical' THEN 0
    WHEN 'high'     THEN 1
    WHEN 'medium'   THEN 2
    ELSE 3
END;

-- AlterTable: HealthScore
ALTER TABLE "HealthScore" ADD COLUMN     "reportId" TEXT;

-- Backfill HealthScore.reportId:
-- each score is matched to the latest report of the same repo created at or
-- before the score; if two scores match one report, only the earliest keeps it.
WITH candidate AS (
    SELECT DISTINCT ON (hs."id")
        hs."id"            AS score_id,
        ar."id"            AS report_id,
        hs."calculatedAt"  AS calculated_at
    FROM "HealthScore" hs
    JOIN "AnalysisReport" ar
      ON ar."repositoryId" = hs."repositoryId"
     AND ar."createdAt" <= hs."calculatedAt"
    ORDER BY hs."id", ar."createdAt" DESC
),
chosen AS (
    SELECT DISTINCT ON (report_id) score_id, report_id
    FROM candidate
    ORDER BY report_id, calculated_at ASC
)
UPDATE "HealthScore" hs
SET "reportId" = chosen.report_id
FROM chosen
WHERE hs."id" = chosen.score_id;

-- CreateIndex
CREATE INDEX "Issue_repositoryId_severityRank_idx" ON "Issue"("repositoryId", "severityRank");

-- CreateIndex
CREATE INDEX "Issue_reportId_idx" ON "Issue"("reportId");

-- CreateIndex
CREATE UNIQUE INDEX "HealthScore_reportId_key" ON "HealthScore"("reportId");

-- CreateIndex
CREATE INDEX "RepoEmbedding_repositoryId_reportId_idx" ON "RepoEmbedding"("repositoryId", "reportId");

-- AddForeignKey
ALTER TABLE "HealthScore" ADD CONSTRAINT "HealthScore_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "AnalysisReport"("id") ON DELETE SET NULL ON UPDATE CASCADE;
