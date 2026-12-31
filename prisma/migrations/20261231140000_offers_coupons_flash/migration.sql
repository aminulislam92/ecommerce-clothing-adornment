-- AlterEnum
ALTER TYPE "CouponType" ADD VALUE 'FREE_DELIVERY';

-- AlterTable
ALTER TABLE "Coupon" ADD COLUMN     "allowSaleItems" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "categoryIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "firstOrderOnly" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isPublic" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "maxDiscount" DECIMAL(10,2),
ADD COLUMN     "note" TEXT,
ADD COLUMN     "perCustomer" INTEGER,
ADD COLUMN     "productIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "scope" TEXT NOT NULL DEFAULT 'ALL',
ADD COLUMN     "startsAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "flashEndsAt" TIMESTAMP(3),
ADD COLUMN     "flashSaleId" TEXT;

-- CreateTable
CREATE TABLE "FlashSale" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "type" TEXT NOT NULL,
    "value" DECIMAL(10,2) NOT NULL,
    "productIds" TEXT[],
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "snapshot" JSONB,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FlashSale_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FlashSale_status_startsAt_idx" ON "FlashSale"("status", "startsAt");

-- CreateIndex
CREATE INDEX "FlashSale_status_endsAt_idx" ON "FlashSale"("status", "endsAt");

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_flashSaleId_fkey" FOREIGN KEY ("flashSaleId") REFERENCES "FlashSale"("id") ON DELETE SET NULL ON UPDATE CASCADE;

