-- AlterEnum
ALTER TYPE "UserStatus" ADD VALUE 'PENDING';

-- AlterTable
ALTER TABLE "devices" ADD COLUMN     "fingerprint" TEXT,
ADD COLUMN     "isTrusted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "trustedAt" TIMESTAMP(3);

-- OTP cũ là dữ liệu ephemeral, xoá sạch trước khi thêm cột token NOT NULL.
DELETE FROM "verification_codes";

-- DropIndex
DROP INDEX "verification_codes_email_type_key";

-- AlterTable
ALTER TABLE "verification_codes" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "consumedAt" TIMESTAMP(3),
ADD COLUMN     "token" TEXT NOT NULL,
ADD COLUMN     "verifiedAt" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "verification_codes_token_key" ON "verification_codes"("token");

-- CreateIndex
CREATE INDEX "verification_codes_email_type_createdAt_idx" ON "verification_codes"("email", "type", "createdAt");

-- CreateIndex
CREATE INDEX "devices_userId_fingerprint_idx" ON "devices"("userId", "fingerprint");
