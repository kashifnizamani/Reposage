/*
  Warnings:

  - You are about to drop the column `errors` on the `AnalysisReport` table. All the data in the column will be lost.
  - You are about to drop the column `styleIssues` on the `AnalysisReport` table. All the data in the column will be lost.
  - You are about to drop the column `warnings` on the `AnalysisReport` table. All the data in the column will be lost.
  - You are about to drop the column `rule` on the `Issue` table. All the data in the column will be lost.
  - Added the required column `codeQualityCount` to the `AnalysisReport` table without a default value. This is not possible if the table is not empty.
  - Added the required column `critical` to the `AnalysisReport` table without a default value. This is not possible if the table is not empty.
  - Added the required column `duplicationCount` to the `AnalysisReport` table without a default value. This is not possible if the table is not empty.
  - Added the required column `high` to the `AnalysisReport` table without a default value. This is not possible if the table is not empty.
  - Added the required column `low` to the `AnalysisReport` table without a default value. This is not possible if the table is not empty.
  - Added the required column `medium` to the `AnalysisReport` table without a default value. This is not possible if the table is not empty.
  - Added the required column `secretsCount` to the `AnalysisReport` table without a default value. This is not possible if the table is not empty.
  - Added the required column `securityCount` to the `AnalysisReport` table without a default value. This is not possible if the table is not empty.
  - Added the required column `grade` to the `HealthScore` table without a default value. This is not possible if the table is not empty.
  - Added the required column `category` to the `Issue` table without a default value. This is not possible if the table is not empty.
  - Added the required column `description` to the `Issue` table without a default value. This is not possible if the table is not empty.
  - Added the required column `reportId` to the `Issue` table without a default value. This is not possible if the table is not empty.
  - Added the required column `title` to the `Issue` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tool` to the `Issue` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "AnalysisReport" DROP COLUMN "errors",
DROP COLUMN "styleIssues",
DROP COLUMN "warnings",
ADD COLUMN     "codeQualityCount" INTEGER NOT NULL,
ADD COLUMN     "critical" INTEGER NOT NULL,
ADD COLUMN     "duplicationCount" INTEGER NOT NULL,
ADD COLUMN     "high" INTEGER NOT NULL,
ADD COLUMN     "low" INTEGER NOT NULL,
ADD COLUMN     "medium" INTEGER NOT NULL,
ADD COLUMN     "secretsCount" INTEGER NOT NULL,
ADD COLUMN     "securityCount" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "HealthScore" ADD COLUMN     "grade" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Issue" DROP COLUMN "rule",
ADD COLUMN     "category" TEXT NOT NULL,
ADD COLUMN     "column" INTEGER,
ADD COLUMN     "description" TEXT NOT NULL,
ADD COLUMN     "endLine" INTEGER,
ADD COLUMN     "relatedFile" TEXT,
ADD COLUMN     "reportId" TEXT NOT NULL,
ADD COLUMN     "ruleId" TEXT,
ADD COLUMN     "title" TEXT NOT NULL,
ADD COLUMN     "tool" TEXT NOT NULL,
ALTER COLUMN "line" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "Issue" ADD CONSTRAINT "Issue_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "AnalysisReport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
