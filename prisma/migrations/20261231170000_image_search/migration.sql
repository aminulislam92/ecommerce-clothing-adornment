-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "imageVec" DOUBLE PRECISION[] DEFAULT ARRAY[]::DOUBLE PRECISION[],
ADD COLUMN     "imageVecModel" TEXT,
ADD COLUMN     "imageVecUrl" TEXT;

