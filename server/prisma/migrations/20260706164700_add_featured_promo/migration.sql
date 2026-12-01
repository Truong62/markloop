-- CreateTable
CREATE TABLE "featured_promos" (
    "id" TEXT NOT NULL,
    "lemonDiscountId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "featured_promos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promo_claims" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "promoId" TEXT NOT NULL,
    "claimedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "promo_claims_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "featured_promos_isActive_idx" ON "featured_promos"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "promo_claims_userId_promoId_key" ON "promo_claims"("userId", "promoId");

-- AddForeignKey
ALTER TABLE "promo_claims" ADD CONSTRAINT "promo_claims_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promo_claims" ADD CONSTRAINT "promo_claims_promoId_fkey" FOREIGN KEY ("promoId") REFERENCES "featured_promos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
