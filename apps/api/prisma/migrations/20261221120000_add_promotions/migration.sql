-- CreateEnum
CREATE TYPE "PromotionMediaType" AS ENUM ('IMAGE', 'VIDEO');

-- CreateTable
CREATE TABLE "Promotion" (
    "id" TEXT NOT NULL,
    "title" TEXT,
    "subtitle" TEXT,
    "mediaType" "PromotionMediaType" NOT NULL DEFAULT 'IMAGE',
    "mediaAssetId" TEXT NOT NULL,
    "linkUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Promotion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Promotion_isActive_sortOrder_createdAt_idx" ON "Promotion"("isActive", "sortOrder", "createdAt");

-- CreateIndex
CREATE INDEX "Promotion_createdById_idx" ON "Promotion"("createdById");

-- AddForeignKey
ALTER TABLE "Promotion" ADD CONSTRAINT "Promotion_mediaAssetId_fkey" FOREIGN KEY ("mediaAssetId") REFERENCES "FileAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Promotion" ADD CONSTRAINT "Promotion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
