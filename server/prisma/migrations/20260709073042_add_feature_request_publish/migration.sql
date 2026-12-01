-- AlterTable
ALTER TABLE "feature_requests" ADD COLUMN     "isPublished" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "feature_requests_isPublished_idx" ON "feature_requests"("isPublished");
