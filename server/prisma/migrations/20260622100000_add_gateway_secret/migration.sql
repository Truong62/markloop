-- Gateway-only raw key storage (command always shows the key, pinpoint-style).
ALTER TABLE "api_keys" ADD COLUMN "secret" TEXT;
