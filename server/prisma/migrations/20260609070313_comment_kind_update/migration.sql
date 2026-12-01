-- AlterTable
ALTER TABLE "pin_comments" ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'comment',
ADD COLUMN     "versionLabel" TEXT;
