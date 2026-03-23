import { PrismaClient, Prisma } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";

const prisma = new PrismaClient();

const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

async function main() {
  await prisma.receipt.deleteMany();
  await prisma.saleItem.deleteMany();
  await prisma.sale.deleteMany();
  await prisma.stockMovement.deleteMany();
  await prisma.debtPayment.deleteMany();
  await prisma.debt.deleteMany();
  await prisma.businessProfile.deleteMany();
  await prisma.product.deleteMany();
  await prisma.user.deleteMany();

  // Clean up existing Supabase auth users with demo email
  const { data: existingUsers } = await supabaseAdmin.auth.admin.listUsers();
  for (const u of (existingUsers?.users || [])) {
    if (u.email === "admin@kudibase.local") {
      await supabaseAdmin.auth.admin.deleteUser(u.id);
    }
  }

  // Create demo admin in Supabase Auth
  const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email: "admin@kudibase.local",
    password: "Demo1234",
    email_confirm: true
  });

  if (authError) {
    throw new Error(`Failed to create Supabase auth user: ${authError.message}`);
  }

  const admin = await prisma.user.create({
    data: {
      name: "Demo Admin",
      email: "admin@kudibase.local",
      supabaseUid: authData.user.id,
      role: "ADMIN"
    }
  });

  await prisma.businessProfile.create({
    data: {
      userId: admin.id,
      businessName: "KudiBase Store",
      ownerName: "Demo Admin",
      phone: "+234800000000",
      email: "admin@kudibase.local",
      address: "12 Market Street, Lagos",
      bankName: "KudiBase Bank",
      accountName: "KudiBase Store",
      accountNumber: "0123456789",
      logoUrl: null,
      reminderMessage:
        "Hello {name}, your outstanding balance at {business} is {balance}. Please make payment to {bankName} {accountNumber} ({accountName})."
    }
  });

  const productsData = [
    { name: "Premium Rice (5kg)", sku: "RICE-5KG", price: 48.5, quantityInStock: 32, lowStockThreshold: 6 },
    { name: "Cooking Oil (1L)", sku: "OIL-1L", price: 7.75, quantityInStock: 58, lowStockThreshold: 10 },
    { name: "Sugar (1kg)", sku: "SUGAR-1KG", price: 3.2, quantityInStock: 90, lowStockThreshold: 15 },
    { name: "Tea Bags (100ct)", sku: "TEA-100", price: 5.4, quantityInStock: 40, lowStockThreshold: 8 },
    { name: "Milk Powder (400g)", sku: "MILK-400", price: 6.9, quantityInStock: 24, lowStockThreshold: 6 },
    { name: "Bread Loaf", sku: "BREAD-LOAF", price: 1.8, quantityInStock: 75, lowStockThreshold: 12 },
    { name: "Laundry Soap", sku: "SOAP-LAUN", price: 2.6, quantityInStock: 50, lowStockThreshold: 10 },
    { name: "Bottled Water (500ml)", sku: "WATER-500", price: 0.9, quantityInStock: 120, lowStockThreshold: 20 }
  ];

  const products = [];
  for (const product of productsData) {
    products.push(
      await prisma.product.create({
        data: {
          ...product,
          price: new Prisma.Decimal(product.price)
        }
      })
    );
  }

  const saleOneItems = [
    { product: products[0], quantity: 2 },
    { product: products[1], quantity: 1 },
    { product: products[5], quantity: 4 }
  ];

  const saleOneTotal = saleOneItems.reduce(
    (sum, item) => sum + item.quantity * item.product.price.toNumber(),
    0
  );

  const saleOne = await prisma.sale.create({
    data: {
      userId: admin.id,
      customerName: "Ada Nwosu",
      customerPhone: "+234800000001",
      paymentMethod: "CASH",
      totalAmount: new Prisma.Decimal(saleOneTotal),
      items: {
        create: saleOneItems.map((item) => ({
          productId: item.product.id,
          quantity: item.quantity,
          unitPriceSnapshot: item.product.price,
          lineTotal: new Prisma.Decimal(
            item.quantity * item.product.price.toNumber()
          )
        }))
      }
    }
  });

  await prisma.receipt.create({
    data: {
      saleId: saleOne.id,
      receiptNumber: "RCPT-0001"
    }
  });

  const saleTwoItems = [
    { product: products[2], quantity: 5 },
    { product: products[3], quantity: 2 }
  ];

  const saleTwoTotal = saleTwoItems.reduce(
    (sum, item) => sum + item.quantity * item.product.price.toNumber(),
    0
  );

  const saleTwo = await prisma.sale.create({
    data: {
      userId: admin.id,
      customerName: "Ifeanyi Okoro",
      customerPhone: "+234800000002",
      paymentMethod: "TRANSFER",
      totalAmount: new Prisma.Decimal(saleTwoTotal),
      items: {
        create: saleTwoItems.map((item) => ({
          productId: item.product.id,
          quantity: item.quantity,
          unitPriceSnapshot: item.product.price,
          lineTotal: new Prisma.Decimal(
            item.quantity * item.product.price.toNumber()
          )
        }))
      }
    }
  });

  await prisma.receipt.create({
    data: {
      saleId: saleTwo.id,
      receiptNumber: "RCPT-0002"
    }
  });

  const debtOne = await prisma.debt.create({
    data: {
      customerName: "Grace Bello",
      phone: "+234800000010",
      amountTotal: new Prisma.Decimal(250),
      amountPaid: new Prisma.Decimal(100),
      balance: new Prisma.Decimal(150),
      status: "PARTIAL"
    }
  });

  await prisma.debtPayment.create({
    data: {
      debtId: debtOne.id,
      amount: new Prisma.Decimal(100),
      note: "Initial payment"
    }
  });

  await prisma.debt.create({
    data: {
      customerName: "Samuel Obi",
      phone: "+234800000011",
      amountTotal: new Prisma.Decimal(80),
      amountPaid: new Prisma.Decimal(0),
      balance: new Prisma.Decimal(80),
      status: "OPEN"
    }
  });

  console.log("Seed complete! Demo login: admin@kudibase.local / Demo1234");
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
