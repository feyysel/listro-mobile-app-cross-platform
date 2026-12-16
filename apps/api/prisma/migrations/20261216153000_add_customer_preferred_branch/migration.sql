-- AlterTable
ALTER TABLE "Customer"
ADD COLUMN     "acceptedPoliciesAt" TIMESTAMP(3),
ADD COLUMN     "preferredBranchId" TEXT;

-- CreateIndex
CREATE INDEX "Customer_preferredBranchId_idx" ON "Customer"("preferredBranchId");

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_preferredBranchId_fkey" FOREIGN KEY ("preferredBranchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
