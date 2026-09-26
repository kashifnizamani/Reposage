-- AlterTable
ALTER TABLE "Issue" ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'open',
ADD COLUMN     "statusNote" TEXT,
ADD COLUMN     "statusUpdatedAt" TIMESTAMP(3);
