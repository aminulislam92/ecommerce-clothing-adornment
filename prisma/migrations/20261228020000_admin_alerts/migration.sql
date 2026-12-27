-- CreateEnum
CREATE TYPE "AlertKind" AS ENUM ('NEW_ORDER', 'ONLINE_PAYMENT', 'LOW_STOCK', 'OUT_OF_STOCK', 'COURIER_RETURN', 'STUCK_SHIPPED', 'INCOMPLETE', 'SUPPLIER_DUE', 'PURCHASE_DUE');

-- AlterTable
ALTER TABLE "ProductVariant" ADD COLUMN     "stockAlert" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "alertsReadAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "AdminAlert" (
    "id" TEXT NOT NULL,
    "kind" "AlertKind" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "href" TEXT,
    "permission" TEXT NOT NULL,
    "refKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminAlert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AdminAlert_refKey_key" ON "AdminAlert"("refKey");

-- CreateIndex
CREATE INDEX "AdminAlert_createdAt_idx" ON "AdminAlert"("createdAt");


-- চালুর সময় যেগুলো আগে থেকেই কম/শেষ, সেগুলোর জন্য একসাথে অনেক নোটিফিকেশন নয় — শুধু নতুন করে নামলে
UPDATE "ProductVariant" SET "stockAlert" = CASE
  WHEN stock <= 0 THEN 2
  WHEN stock <= COALESCE("lowStockAt", 5) THEN 1
  ELSE 0 END;
