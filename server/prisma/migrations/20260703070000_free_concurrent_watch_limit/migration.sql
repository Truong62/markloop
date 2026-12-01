-- Data migration: FREE now defaults to 1 concurrent watch session (plan.constants.ts). Existing rows only
-- change if still on the old unlimited default, so an admin-edited limit is preserved.
UPDATE "plans" SET "maxConcurrentWatch" = 1 WHERE "tier" = 'FREE' AND "maxConcurrentWatch" IS NULL;
