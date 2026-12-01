BEGIN;
-- Dọn dữ liệu tier TEAM/BUSINESS TRƯỚC khi thu hẹp enum: recast sẽ fail nếu còn row dùng giá trị bị bỏ.
DELETE FROM "subscriptions" WHERE "tier" IN ('TEAM', 'BUSINESS');
DELETE FROM "plans" WHERE "tier" IN ('TEAM', 'BUSINESS');

-- AlterEnum
CREATE TYPE "PlanTier_new" AS ENUM ('FREE', 'PRO', 'MAX');
ALTER TABLE "plans" ALTER COLUMN "tier" TYPE "PlanTier_new" USING ("tier"::text::"PlanTier_new");
ALTER TABLE "subscriptions" ALTER COLUMN "tier" TYPE "PlanTier_new" USING ("tier"::text::"PlanTier_new");
ALTER TYPE "PlanTier" RENAME TO "PlanTier_old";
ALTER TYPE "PlanTier_new" RENAME TO "PlanTier";
DROP TYPE "public"."PlanTier_old";
COMMIT;
