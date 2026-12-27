-- AlterTable
ALTER TABLE "IncompleteCheckout" ADD COLUMN     "convertedOrderId" TEXT,
ADD COLUMN     "handledAt" TIMESTAMP(3),
ADD COLUMN     "handledById" TEXT,
ADD COLUMN     "note" TEXT,
ADD COLUMN     "restoreToken" TEXT,
ADD COLUMN     "smsSentAt" TIMESTAMP(3),
ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'checkout',
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'NEW',
ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "tracking" JSONB,
ADD COLUMN     "utmCampaign" TEXT,
ADD COLUMN     "utmMedium" TEXT,
ADD COLUMN     "utmSource" TEXT;

-- CreateTable
CREATE TABLE "MarketingEventLog" (
    "id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "response" TEXT,
    "orderId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketingEventLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MarketingEventLog_createdAt_idx" ON "MarketingEventLog"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingEventLog_platform_event_eventId_key" ON "MarketingEventLog"("platform", "event", "eventId");

-- CreateIndex
CREATE UNIQUE INDEX "IncompleteCheckout_restoreToken_key" ON "IncompleteCheckout"("restoreToken");

-- CreateIndex
CREATE INDEX "IncompleteCheckout_phone_idx" ON "IncompleteCheckout"("phone");

-- CreateIndex
CREATE INDEX "IncompleteCheckout_status_idx" ON "IncompleteCheckout"("status");

-- CreateIndex
CREATE INDEX "Order_utmCampaign_idx" ON "Order"("utmCampaign");

