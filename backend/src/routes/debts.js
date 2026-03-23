import { Router } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../db.js";
import { supabaseAdmin } from "../lib/supabase.js";
import {
  debtCreateSchema,
  debtListSchema,
  debtPaymentSchema
} from "../validation/debt.js";

const router = Router();

router.post("/", async (req, res, next) => {
  try {
    const data = debtCreateSchema.parse(req.body);
    const amountPaid = data.amountPaid ?? 0;

    if (amountPaid > data.amountTotal) {
      return res.status(400).json({ message: "Amount paid exceeds total" });
    }

    const balance = data.amountTotal - amountPaid;
    const status = balance === 0 ? "PAID" : "OPEN";

    const debt = await prisma.debt.create({
      data: {
        customerName: data.customerName,
        phone: data.phone,
        amountTotal: new Prisma.Decimal(data.amountTotal),
        amountPaid: new Prisma.Decimal(amountPaid),
        balance: new Prisma.Decimal(balance),
        status
      }
    });

    return res.status(201).json({ debt });
  } catch (error) {
    if (error?.name === "ZodError") {
      return res.status(400).json({ message: "Invalid debt data" });
    }
    return next(error);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const parsed = debtListSchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid filter parameters" });
    }

    const { status, startDate, endDate } = parsed.data;

    const where = {
      ...(status ? { status } : {}),
      ...(startDate || endDate
        ? {
          createdAt: {
            ...(startDate ? { gte: new Date(startDate) } : {}),
            ...(endDate ? { lte: new Date(endDate) } : {})
          }
        }
        : {})
    };

    const debts = await prisma.debt.findMany({
      where,
      orderBy: { createdAt: "desc" }
    });

    return res.json({ items: debts });
  } catch (error) {
    return next(error);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const debt = await prisma.debt.findUnique({
      where: { id: req.params.id },
      include: { payments: true }
    });

    if (!debt) {
      return res.status(404).json({ message: "Debt not found" });
    }

    return res.json({ debt });
  } catch (error) {
    return next(error);
  }
});

router.post("/:id/payments", async (req, res, next) => {
  try {
    const data = debtPaymentSchema.parse(req.body);

    const debt = await prisma.debt.findUnique({
      where: { id: req.params.id }
    });

    if (!debt) {
      return res.status(404).json({ message: "Debt not found" });
    }

    const balance = debt.balance.toNumber();
    if (data.amount > balance) {
      return res.status(400).json({ message: "Payment exceeds outstanding balance" });
    }

    const newPaid = debt.amountPaid.toNumber() + data.amount;
    const newBalance = balance - data.amount;
    const status = newBalance === 0 ? "PAID" : "OPEN";

    const payment = await prisma.debtPayment.create({
      data: {
        debtId: debt.id,
        amount: new Prisma.Decimal(data.amount),
        note: data.note
      }
    });

    const updatedDebt = await prisma.debt.update({
      where: { id: debt.id },
      data: {
        amountPaid: new Prisma.Decimal(newPaid),
        balance: new Prisma.Decimal(newBalance),
        status
      }
    });

    const result = { payment, debt: updatedDebt };

    return res.status(201).json(result);
  } catch (error) {
    if (error?.name === "ZodError") {
      return res.status(400).json({ message: "Invalid payment data" });
    }
    return next(error);
  }
});

router.get("/:id/reminder-link", async (req, res, next) => {
  try {
    const debt = await prisma.debt.findUnique({
      where: { id: req.params.id }
    });

    if (!debt) {
      return res.status(404).json({ message: "Debt not found" });
    }

    if (!debt.phone) {
      return res.status(400).json({ message: "Customer phone not available" });
    }

    let businessName = req.query.businessName || "Your Business";
    let reminderTemplate = null;
    let bankName = "";
    let accountNumber = "";
    let accountName = "";
    const header = req.headers.authorization || "";
    const [type, token] = header.split(" ");
    if (type === "Bearer" && token) {
      try {
        const { data: { user: supabaseUser } } = await supabaseAdmin.auth.getUser(token);
        if (supabaseUser) {
          const dbUser = await prisma.user.findUnique({
            where: { supabaseUid: supabaseUser.id }
          });
          if (dbUser) {
            const profile = await prisma.businessProfile.findUnique({
              where: { userId: dbUser.id }
            });
            if (profile?.businessName) {
              businessName = profile.businessName;
            }
            bankName = profile?.bankName || "";
            accountNumber = profile?.accountNumber || "";
            accountName = profile?.accountName || "";
            if (profile?.reminderMessage) {
              reminderTemplate = profile.reminderMessage;
            }
          }
        }
      } catch {
        // ignore invalid token
      }
    }

    const balanceValue = debt.balance.toNumber();
    const defaultMessage = `Hello ${debt.customerName}, your outstanding balance at ${businessName} is ${balanceValue}. Please make payment to ${bankName} ${accountNumber} (${accountName || businessName}).`;
    const message = reminderTemplate
      ? reminderTemplate
        .replace(/\{name\}/gi, debt.customerName || "Customer")
        .replace(/\{balance\}/gi, String(balanceValue))
        .replace(/\{business\}/gi, businessName)
        .replace(/\{bankName\}/gi, bankName)
        .replace(/\{accountNumber\}/gi, accountNumber)
        .replace(/\{accountName\}/gi, accountName || businessName)
      : defaultMessage;
    const url = `https://wa.me/${debt.phone}?text=${encodeURIComponent(message)}`;

    return res.json({ url });
  } catch (error) {
    return next(error);
  }
});

export default router;
