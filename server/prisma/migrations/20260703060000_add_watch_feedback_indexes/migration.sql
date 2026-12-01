-- watch_feedback now probes with aggregates every 2s per connected agent:
--   max(updatedAt) over the project's pins + max(createdAt) over its human comments (joined via pinId).
-- These composite indexes keep both aggregates index-only instead of scanning every row.

-- CreateIndex
CREATE INDEX "pins_projectId_updatedAt_idx" ON "pins"("projectId", "updatedAt");

-- CreateIndex
CREATE INDEX "pin_comments_pinId_createdAt_idx" ON "pin_comments"("pinId", "createdAt");
