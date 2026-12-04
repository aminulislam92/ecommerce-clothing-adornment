-- AlterEnum
ALTER TYPE "OrderStatus" ADD VALUE 'RETURN_PENDING';

-- CreateTable
CREATE TABLE "IncompleteCheckout" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "name" TEXT,
    "district" TEXT,
    "area" TEXT,
    "address" TEXT,
    "items" JSONB NOT NULL,
    "subtotal" DECIMAL(10,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IncompleteCheckout_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "IncompleteCheckout_sessionId_key" ON "IncompleteCheckout"("sessionId");

-- CreateIndex
CREATE INDEX "IncompleteCheckout_updatedAt_idx" ON "IncompleteCheckout"("updatedAt");
