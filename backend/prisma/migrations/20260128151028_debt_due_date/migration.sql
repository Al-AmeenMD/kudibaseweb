/*
  Warnings:

  - A unique constraint covering the columns `[saleId]` on the table `Debt` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "Debt" ADD COLUMN     "saleId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Debt_saleId_key" ON "Debt"("saleId");

-- AddForeignKey
ALTER TABLE "Debt" ADD CONSTRAINT "Debt_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE SET NULL ON UPDATE CASCADE;
