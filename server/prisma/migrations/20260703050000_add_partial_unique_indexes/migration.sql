-- One MCP gateway key per user: dedupe first (keep the newest per owner), then enforce with a partial
-- unique index. Prisma schema can't express partial indexes — documented on the ApiKey model.
DELETE FROM "api_keys" a
USING "api_keys" b
WHERE a."isGateway"
  AND b."isGateway"
  AND a."ownerId" = b."ownerId"
  AND (a."createdAt", a."id") < (b."createdAt", b."id");

CREATE UNIQUE INDEX "api_keys_gateway_ownerId_key" ON "api_keys"("ownerId") WHERE "isGateway";

-- One pending shareable link per workspace/project: revoke older duplicates (keep the newest), then
-- enforce with partial unique indexes. Documented on the Invite model.
UPDATE "invites" a
SET "status" = 'revoked'
FROM "invites" b
WHERE a."isLink"
  AND b."isLink"
  AND a."status" = 'pending'
  AND b."status" = 'pending'
  AND a."workspaceId" IS NOT NULL
  AND a."workspaceId" = b."workspaceId"
  AND (a."createdAt", a."id") < (b."createdAt", b."id");

UPDATE "invites" a
SET "status" = 'revoked'
FROM "invites" b
WHERE a."isLink"
  AND b."isLink"
  AND a."status" = 'pending'
  AND b."status" = 'pending'
  AND a."projectId" IS NOT NULL
  AND a."projectId" = b."projectId"
  AND (a."createdAt", a."id") < (b."createdAt", b."id");

CREATE UNIQUE INDEX "invites_workspace_link_pending_key" ON "invites"("workspaceId")
WHERE "isLink" AND "status" = 'pending';

CREATE UNIQUE INDEX "invites_project_link_pending_key" ON "invites"("projectId")
WHERE "isLink" AND "status" = 'pending';
