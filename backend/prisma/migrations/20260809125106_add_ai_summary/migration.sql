-- AlterTable
ALTER TABLE "AnalysisReport" ADD COLUMN     "aiStatus" TEXT NOT NULL DEFAULT 'pending';

-- CreateTable
CREATE TABLE "AiSummary" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "executiveSummary" TEXT NOT NULL,
    "topPriorities" JSONB NOT NULL,
    "quickWins" JSONB NOT NULL,
    "reportId" TEXT NOT NULL,

    CONSTRAINT "AiSummary_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AiSummary_reportId_key" ON "AiSummary"("reportId");

-- AddForeignKey
ALTER TABLE "AiSummary" ADD CONSTRAINT "AiSummary_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "AnalysisReport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
