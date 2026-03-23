import { Router } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../db.js";
import { auth } from "../middleware/auth.js";
import { saleCreateSchema, saleListSchema } from "../validation/sales.js";

const router = Router();

router.use(auth);

function formatDateKey(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

function startOfUtcDay(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function endOfUtcDay(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59, 999));
}

async function generateReceiptNumber(tx, createdAt) {
  const dayStart = startOfUtcDay(createdAt);
  const dayEnd = endOfUtcDay(createdAt);
  const count = await tx.receipt.count({
    where: {
      createdAt: {
        gte: dayStart,
        lte: dayEnd
      }
    }
  });
  const sequence = String(count + 1).padStart(4, "0");
  return `KDB-${formatDateKey(createdAt)}-${sequence}`;
}

router.post("/", async (req, res, next) => {
  try {
    const data = saleCreateSchema.parse(req.body);
    const createdAt = new Date();
    const isPayLater = data.paymentMethod === "PAY_LATER";

    if (isPayLater) {
      if (!data.customerName || !data.customerPhone || !data.dueDate) {
        return res.status(400).json({
          message: "Customer name, phone, and due date are required for pay later"
        });
      }
      if (Number.isNaN(new Date(data.dueDate).getTime())) {
        return res.status(400).json({ message: "Invalid due date" });
      }
    }

    const productIds = data.items.map((item) => item.productId);
    const products = await prisma.product.findMany({
      where: { id: { in: productIds } }
    });

    if (products.length !== productIds.length) {
      return res.status(404).json({ message: "One or more products not found" });
    }

    const productMap = new Map(products.map((p) => [p.id, p]));

    for (const item of data.items) {
      const product = productMap.get(item.productId);
      if (!product) {
        return res.status(404).json({ message: "Product not found" });
      }
      if (item.quantity > product.quantityInStock) {
        return res.status(400).json({
          message: `Insufficient stock for ${product.name} (available ${product.quantityInStock})`
        });
      }
    }

    const saleItemsData = data.items.map((item) => {
      const product = productMap.get(item.productId);
      const unitPrice = product.price;
      const lineTotal = new Prisma.Decimal(
        item.quantity * product.price.toNumber()
      );
      return {
        productId: item.productId,
        quantity: item.quantity,
        unitPriceSnapshot: unitPrice,
        lineTotal
      };
    });

    const totalAmount = saleItemsData.reduce(
      (sum, item) => sum.add(item.lineTotal),
      new Prisma.Decimal(0)
    );

    const sale = await prisma.sale.create({
      data: {
        userId: req.user?.userId,
        customerName: data.customerName,
        customerPhone: data.customerPhone,
        paymentMethod: data.paymentMethod,
        totalAmount,
        createdAt,
        items: {
          create: saleItemsData
        }
      }
    });

    // Run stock updates, stock movements, and receipt generation in parallel
    const stockOps = data.items.flatMap((item) => {
      const product = productMap.get(item.productId);
      return [
        prisma.product.update({
          where: { id: product.id },
          data: { quantityInStock: product.quantityInStock - item.quantity }
        }),
        prisma.stockMovement.create({
          data: {
            productId: product.id,
            type: "OUT",
            quantity: item.quantity,
            note: "Sale"
          }
        })
      ];
    });

    const receiptNumberPromise = generateReceiptNumber(prisma, createdAt);

    // Wait for receipt number + all stock ops in parallel
    const [receiptNumber] = await Promise.all([receiptNumberPromise, ...stockOps]);

    const receipt = await prisma.receipt.create({
      data: {
        saleId: sale.id,
        receiptNumber,
        createdAt
      }
    });

    let debt = null;
    if (isPayLater) {
      const amountReceived = data.amountReceived ?? 0;
      if (amountReceived >= totalAmount.toNumber()) {
        return res.status(400).json({
          message: "Amount received must be less than total for pay later"
        });
      }

      const balance = totalAmount.toNumber() - amountReceived;
      const status = amountReceived > 0 ? "PARTIAL" : "OPEN";

      debt = await prisma.debt.create({
        data: {
          saleId: sale.id,
          customerName: data.customerName,
          phone: data.customerPhone,
          amountTotal: totalAmount,
          amountPaid: new Prisma.Decimal(amountReceived),
          balance: new Prisma.Decimal(balance),
          status,
          dueDate: new Date(data.dueDate)
        }
      });

      if (amountReceived > 0) {
        await prisma.debtPayment.create({
          data: {
            debtId: debt.id,
            amount: new Prisma.Decimal(amountReceived),
            note: "Initial payment"
          }
        });
      }
    }

    const result = { sale, receipt, debt };

    return res.status(201).json(result);
  } catch (error) {
    if (error?.name === "ZodError") {
      return res.status(400).json({ message: "Invalid sale data" });
    }
    return next(error);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const parsed = saleListSchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid filter parameters" });
    }

    const { startDate, endDate, paymentMethod } = parsed.data;

    const where = {
      ...(paymentMethod ? { paymentMethod } : {}),
      ...(startDate || endDate
        ? {
          createdAt: {
            ...(startDate ? { gte: new Date(startDate) } : {}),
            ...(endDate ? { lte: new Date(endDate) } : {})
          }
        }
        : {})
    };

    const role = req.user?.role;
    const scopedWhere =
      role === "ADMIN" ? where : { ...where, userId: req.user?.userId };

    const sales = await prisma.sale.findMany({
      where: scopedWhere,
      orderBy: { createdAt: "desc" },
      include: {
        receipt: true,
        user: { select: { id: true, name: true, email: true, role: true } }
      }
    });

    return res.json({ items: sales });
  } catch (error) {
    return next(error);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const sale = await prisma.sale.findUnique({
      where: { id: req.params.id },
      include: {
        items: { include: { product: { select: { id: true, name: true } } } },
        receipt: true,
        debt: true
      }
    });

    if (!sale) {
      return res.status(404).json({ message: "Sale not found" });
    }

    return res.json({ sale });
  } catch (error) {
    return next(error);
  }
});

export default router;
