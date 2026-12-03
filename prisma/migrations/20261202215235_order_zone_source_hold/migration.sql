-- CreateEnum
CREATE TYPE "DeliveryZone" AS ENUM ('INSIDE_DHAKA', 'SUB_DHAKA', 'OUTSIDE_DHAKA');

-- CreateEnum
CREATE TYPE "OrderSource" AS ENUM ('WEBSITE', 'FACEBOOK', 'MESSENGER', 'WHATSAPP', 'PHONE', 'INSTAGRAM', 'TIKTOK', 'OTHER');

-- AlterEnum
ALTER TYPE "OrderStatus" ADD VALUE 'ON_HOLD';

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "deliveryZone" "DeliveryZone" NOT NULL DEFAULT 'OUTSIDE_DHAKA',
ADD COLUMN     "source" "OrderSource" NOT NULL DEFAULT 'WEBSITE';
