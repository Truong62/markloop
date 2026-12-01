-- CreateIndex
CREATE INDEX "pin_comments_createdAt_idx" ON "pin_comments"("createdAt");

-- CreateIndex
CREATE INDEX "pins_createdAt_idx" ON "pins"("createdAt");

-- CreateIndex
CREATE INDEX "subscriptions_status_idx" ON "subscriptions"("status");

-- CreateIndex
CREATE INDEX "subscriptions_createdAt_idx" ON "subscriptions"("createdAt");

-- CreateIndex
CREATE INDEX "users_createdAt_idx" ON "users"("createdAt");

-- CreateIndex
CREATE INDEX "versions_createdAt_idx" ON "versions"("createdAt");
