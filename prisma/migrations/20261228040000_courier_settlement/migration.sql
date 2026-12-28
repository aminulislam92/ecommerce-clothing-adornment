-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AlertKind" ADD VALUE 'COURIER_DUE';
ALTER TYPE "AlertKind" ADD VALUE 'RETURN_NOT_RECEIVED';
ALTER TYPE "AlertKind" ADD VALUE 'RETURN_RATE';
ALTER TYPE "AlertKind" ADD VALUE 'SETTLEMENT_SHORT';

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "settledAt" TIMESTAMP(3),
ADD COLUMN     "shippedAt" TIMESTAMP(3),
ADD COLUMN     "returningAt" TIMESTAMP(3),
ADD COLUMN     "settlementId" TEXT;

-- CreateTable
CREATE TABLE "CourierSettlement" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "courier" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "reference" TEXT,
    "expected" DECIMAL(12,2) NOT NULL,
    "received" DECIMAL(12,2) NOT NULL,
    "deliveryFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "codFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "returnFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "method" TEXT,
    "note" TEXT,
    "receipt" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourierSettlement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CourierSettlement_number_key" ON "CourierSettlement"("number");

-- CreateIndex
CREATE INDEX "CourierSettlement_courier_date_idx" ON "CourierSettlement"("courier", "date");

-- CreateIndex
CREATE INDEX "Order_courierName_status_settlementId_idx" ON "Order"("courierName", "status", "settlementId");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_settlementId_fkey" FOREIGN KEY ("settlementId") REFERENCES "CourierSettlement"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- চালুর আগের ডেলিভারিগুলো "টাকা বুঝে পাওয়া" ধরা — না হলে পুরনো সব অর্ডার পাওনা দেখাত।
-- হিসাব এখন থেকে শুরু; দরকার হলে দোকান নিজে পুরনোগুলো ঠিক করে নেবে।
UPDATE "Order" SET "settledAt" = COALESCE("deliveredAt", "updatedAt") WHERE status = 'DELIVERED';

-- কুরিয়ারে দেওয়ার আর ফেরত শুরুর দিন — ইতিহাস থেকে (না পেলে শেষ বদলের দিন)
UPDATE "Order" o SET "shippedAt" = COALESCE(
  (SELECT max(a."createdAt") FROM "OrderActivity" a
    WHERE a."orderId" = o.id AND a.kind = 'STATUS_CHANGED' AND a.message ~ '→ কুরিয়ারে'),
  o."updatedAt")
WHERE o.status IN ('SHIPPED', 'DELIVERED', 'RETURN_PENDING', 'RETURNED');

UPDATE "Order" o SET "returningAt" = COALESCE(
  (SELECT max(a."createdAt") FROM "OrderActivity" a
    WHERE a."orderId" = o.id AND a.kind = 'STATUS_CHANGED' AND a.message ~ '→ ফেরত আসছে'),
  o."updatedAt")
WHERE o.status IN ('RETURN_PENDING', 'RETURNED');
