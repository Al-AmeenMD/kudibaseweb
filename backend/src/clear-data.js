import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("Clearing all transactional and product data from the database...");

  // Delete dependent records first to satisfy foreign key constraints
  console.log("Deleting receipts...");
  await prisma.receipt.deleteMany();

  console.log("Deleting sale items...");
  await prisma.saleItem.deleteMany();

  console.log("Deleting sales...");
  await prisma.sale.deleteMany();

  console.log("Deleting stock movements...");
  await prisma.stockMovement.deleteMany();

  console.log("Deleting debt payments...");
  await prisma.debtPayment.deleteMany();

  console.log("Deleting debts...");
  await prisma.debt.deleteMany();

  console.log("Deleting products...");
  await prisma.product.deleteMany();

  console.log("Pruning complete! Users and business profiles have been preserved.");
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
