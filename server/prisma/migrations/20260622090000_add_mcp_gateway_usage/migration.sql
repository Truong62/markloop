-- AlterTable: MCP gateway key flag + per-key usage counters
ALTER TABLE "api_keys"
  ADD COLUMN "isGateway" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "toolCalls" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "bytesProcessed" BIGINT NOT NULL DEFAULT 0;
