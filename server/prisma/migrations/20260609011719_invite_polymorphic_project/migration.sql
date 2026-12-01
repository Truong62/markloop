-- AlterTable
ALTER TABLE "invites" ADD COLUMN     "projectId" TEXT,
ALTER COLUMN "workspaceId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "invites_projectId_idx" ON "invites"("projectId");

-- AddForeignKey
ALTER TABLE "invites" ADD CONSTRAINT "invites_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
