-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "minPrice" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "totalStock" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "Product_isActive_createdAt_idx" ON "Product"("isActive", "createdAt");

-- CreateIndex
CREATE INDEX "Product_isActive_minPrice_idx" ON "Product"("isActive", "minPrice");

-- বিদ্যমান পণ্যের জন্য মান হিসাব (backfill)
UPDATE "Product" p SET
  "minPrice" = COALESCE((
    SELECT MIN(COALESCE(v."price", p."salePrice", p."basePrice"))
    FROM "ProductVariant" v WHERE v."productId" = p."id"
  ), COALESCE(p."salePrice", p."basePrice")),
  "totalStock" = COALESCE((SELECT SUM(v."stock") FROM "ProductVariant" v WHERE v."productId" = p."id"), 0);
