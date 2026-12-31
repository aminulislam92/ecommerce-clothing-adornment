-- CreateEnum
CREATE TYPE "CustomerNotifKind" AS ENUM ('ORDER_STATUS', 'PAYMENT', 'PRICE_DROP', 'BACK_IN_STOCK', 'SECURITY', 'OFFER');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "offersOptOut" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "WishlistItem" ADD COLUMN     "lastInStock" BOOLEAN,
ADD COLUMN     "lastPrice" DECIMAL(10,2);

-- CreateTable
CREATE TABLE "CustomerNotification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "CustomerNotifKind" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "href" TEXT,
    "refKey" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "broadcastId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerNotification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationBroadcast" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "href" TEXT,
    "audience" TEXT NOT NULL,
    "productId" TEXT,
    "sentCount" INTEGER NOT NULL DEFAULT 0,
    "smsCount" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationBroadcast_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PushSubscription" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),

    CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CustomerNotification_userId_readAt_idx" ON "CustomerNotification"("userId", "readAt");

-- CreateIndex
CREATE INDEX "CustomerNotification_createdAt_idx" ON "CustomerNotification"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerNotification_userId_refKey_key" ON "CustomerNotification"("userId", "refKey");

-- CreateIndex
CREATE UNIQUE INDEX "PushSubscription_endpoint_key" ON "PushSubscription"("endpoint");

-- CreateIndex
CREATE INDEX "PushSubscription_userId_idx" ON "PushSubscription"("userId");

-- AddForeignKey
ALTER TABLE "CustomerNotification" ADD CONSTRAINT "CustomerNotification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerNotification" ADD CONSTRAINT "CustomerNotification_broadcastId_fkey" FOREIGN KEY ("broadcastId") REFERENCES "NotificationBroadcast"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PushSubscription" ADD CONSTRAINT "PushSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- আগে থেকে পছন্দে রাখা পণ্যে এখনকার দাম/স্টক বসানো — চালুর দিন সবার কাছে একসাথে নোটিফিকেশন যাবে না
UPDATE "WishlistItem" w SET
  "lastPrice" = COALESCE(NULLIF(p."minPrice", 0), p."salePrice", p."basePrice"),
  "lastInStock" = p."totalStock" > 0
FROM "Product" p WHERE p.id = w."productId";
