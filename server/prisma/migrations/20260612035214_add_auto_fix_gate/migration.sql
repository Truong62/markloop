-- AlterTable
ALTER TABLE "pins" ADD COLUMN     "autoFix" BOOLEAN;

-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "allowAutoFix" BOOLEAN NOT NULL DEFAULT true;
