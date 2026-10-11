-- ============================================================================
-- Batch 4: code snippets, AI triage, research labels, scoring/performance data
-- Only ADDS nullable columns / columns with defaults. No data is changed.
-- (commitSha and linesOfCode already exist from 20261009010000_analysis_reliability.)
-- ============================================================================

-- AlterTable
ALTER TABLE "Issue" ADD COLUMN     "snippet" TEXT,
ADD COLUMN     "snippetStartLine" INTEGER,
ADD COLUMN     "aiVerdict" TEXT,
ADD COLUMN     "aiConfidence" DOUBLE PRECISION,
ADD COLUMN     "aiReason" TEXT,
ADD COLUMN     "aiFix" TEXT,
ADD COLUMN     "aiVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "humanLabel" TEXT,
ADD COLUMN     "humanLabel2" TEXT,
ADD COLUMN     "labeledAt" TIMESTAMP(3),
ADD COLUMN     "evalSample" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "evalSampleOrder" INTEGER;

-- AlterTable
ALTER TABLE "AnalysisReport" ADD COLUMN     "impactTotal" DOUBLE PRECISION,
ADD COLUMN     "legacyScore" DOUBLE PRECISION,
ADD COLUMN     "durationMs" INTEGER,
ADD COLUMN     "toolDurationsMs" JSONB,
ADD COLUMN     "triageStatus" TEXT NOT NULL DEFAULT 'none',
ADD COLUMN     "triageError" TEXT,
ADD COLUMN     "triageModel" TEXT,
ADD COLUMN     "triageCalls" INTEGER,
ADD COLUMN     "triageDurationMs" INTEGER,
ADD COLUMN     "adjustedScore" DOUBLE PRECISION;

-- CreateIndex
CREATE INDEX "Issue_evalSample_evalSampleOrder_idx" ON "Issue"("evalSample", "evalSampleOrder");
