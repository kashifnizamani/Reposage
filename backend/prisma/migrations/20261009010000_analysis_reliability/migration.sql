ALTER TABLE "AnalysisReport"
  ADD COLUMN "commitSha" TEXT,
  ADD COLUMN "branch" TEXT,
  ADD COLUMN "linesOfCode" INTEGER,
  ADD COLUMN "scanMetadata" JSONB,
  ADD COLUMN "scoringVersion" TEXT,
  ADD COLUMN "embeddingStatus" TEXT NOT NULL DEFAULT 'none';
DROP INDEX "Repository_githubRepoId_key";
-- Previous external identities appended the user id; all identities now use the real GitHub id.
UPDATE "Repository" SET "githubRepoId" = split_part("githubRepoId", '-', 1);
-- Consolidate an external copy and a synced copy belonging to the same user.
CREATE TEMP TABLE repo_merges AS
SELECT id AS old_id, first_value(id) OVER (
  PARTITION BY "githubRepoId", "ownerId" ORDER BY "isExternal", id
) AS keep_id FROM "Repository";
DELETE FROM repo_merges WHERE old_id = keep_id;
UPDATE "Commit" c SET "repositoryId" = m.keep_id FROM repo_merges m WHERE c."repositoryId" = m.old_id;
UPDATE "Issue" c SET "repositoryId" = m.keep_id FROM repo_merges m WHERE c."repositoryId" = m.old_id;
UPDATE "AnalysisReport" c SET "repositoryId" = m.keep_id FROM repo_merges m WHERE c."repositoryId" = m.old_id;
UPDATE "HealthScore" c SET "repositoryId" = m.keep_id FROM repo_merges m WHERE c."repositoryId" = m.old_id;
UPDATE "RepoEmbedding" c SET "repositoryId" = m.keep_id FROM repo_merges m WHERE c."repositoryId" = m.old_id;
UPDATE "ChatSession" c SET "repositoryId" = m.keep_id FROM repo_merges m WHERE c."repositoryId" = m.old_id;
DELETE FROM "Repository" r USING repo_merges m WHERE r.id = m.old_id;
DROP TABLE repo_merges;
CREATE UNIQUE INDEX "Repository_githubRepoId_ownerId_key" ON "Repository"("githubRepoId", "ownerId");
CREATE INDEX "AnalysisReport_repositoryId_createdAt_idx" ON "AnalysisReport"("repositoryId", "createdAt" DESC);
