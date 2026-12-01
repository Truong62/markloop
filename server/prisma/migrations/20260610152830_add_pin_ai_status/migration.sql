-- CreateEnum
CREATE TYPE "AiStatus" AS ENUM ('QUEUED', 'WORKING', 'FINISHING', 'APPLIED', 'FAILED');

-- AlterTable
ALTER TABLE "pins" ADD COLUMN     "aiStatus" "AiStatus",
ADD COLUMN     "aiStatusAt" TIMESTAMP(3),
ADD COLUMN     "aiStatusNote" TEXT;
