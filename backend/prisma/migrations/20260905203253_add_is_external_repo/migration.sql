-- DropIndex
DROP INDEX "repo_embedding_hnsw_idx";

-- AlterTable
ALTER TABLE "Repository" ADD COLUMN     "isExternal" BOOLEAN NOT NULL DEFAULT false;
