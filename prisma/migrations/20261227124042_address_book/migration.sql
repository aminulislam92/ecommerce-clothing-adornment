-- AlterTable
ALTER TABLE "Address" ADD COLUMN     "dhakaArea" TEXT;

-- CreateIndex
CREATE INDEX "Address_userId_idx" ON "Address"("userId");
