-- CreateEnum
CREATE TYPE "StockReason" AS ENUM ('SALE', 'CANCEL', 'RETURN', 'ORDER_EDIT', 'PRODUCT_EDIT', 'INITIAL', 'PURCHASE', 'ADJUST', 'DAMAGE', 'LOSS', 'COUNT');

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "unitCost" DECIMAL(10,2);

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" TEXT NOT NULL,
    "variantId" TEXT,
    "productId" TEXT,
    "sku" TEXT NOT NULL,
    "label" TEXT,
    "change" INTEGER NOT NULL,
    "before" INTEGER NOT NULL,
    "after" INTEGER NOT NULL,
    "reason" "StockReason" NOT NULL,
    "note" TEXT,
    "orderId" TEXT,
    "refId" TEXT,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StockMovement_variantId_createdAt_idx" ON "StockMovement"("variantId", "createdAt");

-- CreateIndex
CREATE INDEX "StockMovement_productId_createdAt_idx" ON "StockMovement"("productId", "createdAt");

-- CreateIndex
CREATE INDEX "StockMovement_createdAt_idx" ON "StockMovement"("createdAt");

-- CreateIndex
CREATE INDEX "StockMovement_orderId_idx" ON "StockMovement"("orderId");

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- শুরুর লাইন: খাতা চালুর সময় প্রতিটি ভ্যারিয়েন্টে যত স্টক ছিল
INSERT INTO "StockMovement" ("id", "variantId", "productId", "sku", "label", "change", "before", "after", "reason", "note")
SELECT 'sm_' || md5(v."id" || ':opening'), v."id", v."productId", v."sku", v."label", v."stock", 0, v."stock", 'INITIAL', 'খাতা চালুর সময়ের স্টক'
FROM "ProductVariant" v
ON CONFLICT DO NOTHING;
