CREATE TABLE "mcp_chunk_sessions" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "mcp_chunk_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "mcp_chunks" (
    "sessionId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    CONSTRAINT "mcp_chunks_pkey" PRIMARY KEY ("sessionId","seq")
);

CREATE TABLE "mcp_watch_leases" (
    "id" TEXT NOT NULL,
    "entityKey" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "mcp_watch_leases_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "throttle_hits" (
    "key" TEXT NOT NULL,
    "hits" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "throttle_hits_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "mcp_chunk_sessions_createdAt_idx" ON "mcp_chunk_sessions"("createdAt");

CREATE INDEX "mcp_watch_leases_entityKey_expiresAt_idx" ON "mcp_watch_leases"("entityKey", "expiresAt");

CREATE INDEX "throttle_hits_expiresAt_idx" ON "throttle_hits"("expiresAt");

ALTER TABLE "mcp_chunks" ADD CONSTRAINT "mcp_chunks_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "mcp_chunk_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER ROLE CURRENT_USER SET idle_session_timeout = '60s';
