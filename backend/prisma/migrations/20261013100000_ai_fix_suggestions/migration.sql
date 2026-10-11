-- AI fix suggestions: saved per issue so each fix is generated only once.
ALTER TABLE "Issue" ADD COLUMN     "fixSuggestion" JSONB,
ADD COLUMN     "fixGeneratedAt" TIMESTAMP(3);
