-- Invite.token already has a UNIQUE constraint (invites_token_key) — the extra @@index([token]) was redundant.
DROP INDEX "invites_token_idx";
