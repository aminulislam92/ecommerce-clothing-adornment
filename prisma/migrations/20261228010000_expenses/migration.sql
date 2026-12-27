-- CreateEnum
CREATE TYPE "ExpenseCategory" AS ENUM ('ADS', 'RENT', 'SALARY', 'PACKAGING', 'COURIER', 'UTILITY', 'OTHER');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "deliveredAt" TIMESTAMP(3),
ADD COLUMN     "returnedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Expense" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "category" "ExpenseCategory" NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "note" TEXT,
    "campaign" TEXT,
    "receipt" TEXT,
    "recurringId" TEXT,
    "period" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecurringExpense" (
    "id" TEXT NOT NULL,
    "category" "ExpenseCategory" NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "note" TEXT NOT NULL,
    "dayOfMonth" INTEGER NOT NULL DEFAULT 1,
    "startMonth" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecurringExpense_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Expense_date_idx" ON "Expense"("date");

-- CreateIndex
CREATE INDEX "Expense_category_date_idx" ON "Expense"("category", "date");

-- CreateIndex
CREATE UNIQUE INDEX "Expense_recurringId_period_key" ON "Expense"("recurringId", "period");

-- CreateIndex
CREATE INDEX "Order_status_deliveredAt_idx" ON "Order"("status", "deliveredAt");

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_recurringId_fkey" FOREIGN KEY ("recurringId") REFERENCES "RecurringExpense"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- পুরনো অর্ডার: ডেলিভারি/ফেরতের দিন ইতিহাস থেকে (না পেলে শেষ বদলের দিন)
UPDATE "Order" o SET "deliveredAt" = COALESCE(
  (SELECT max(a."createdAt") FROM "OrderActivity" a
    WHERE a."orderId" = o.id AND a.kind = 'STATUS_CHANGED' AND a.message ~ '→ ডেলিভারড'),
  o."updatedAt")
WHERE o.status = 'DELIVERED';

UPDATE "Order" o SET "returnedAt" = COALESCE(
  (SELECT max(a."createdAt") FROM "OrderActivity" a
    WHERE a."orderId" = o.id AND a.kind = 'STATUS_CHANGED' AND a.message ~ '→ ফেরত($| \(| —)'),
  o."updatedAt")
WHERE o.status = 'RETURNED';
