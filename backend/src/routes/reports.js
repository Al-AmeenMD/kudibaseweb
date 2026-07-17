import { Router } from "express";
import { prisma } from "../db.js";
import { auth } from "../middleware/auth.js";

const router = Router();

router.use(auth);

router.get("/sales-summary", async (req, res, next) => {
  try {
    const { startDate, endDate, scope } = req.query;
    const start = startDate ? new Date(startDate) : null;
    const end = endDate ? new Date(endDate) : null;

    if ((startDate && Number.isNaN(start.getTime())) || (endDate && Number.isNaN(end.getTime()))) {
      return res.status(400).json({ message: "Invalid date range" });
    }

    const baseWhere = start || end
      ? { createdAt: { ...(start ? { gte: start } : {}), ...(end ? { lte: end } : {}) } }
      : {};
    const role = req.user?.role;
    const forceSelf = role === "ADMIN" && scope === "me";
    const where = role === "ADMIN" && !forceSelf
      ? baseWhere
      : { ...baseWhere, userId: req.user?.userId };

    const debtsWhere = role === "ADMIN" && !forceSelf
      ? baseWhere
      : { ...baseWhere, sale: { userId: req.user?.userId } };

    const [sales, debts, items] = await Promise.all([
      prisma.sale.findMany({
        where,
        select: {
          id: true,
          totalAmount: true,
          paymentMethod: true,
          customerName: true,
          createdAt: true
        }
      }),
      prisma.debt.findMany({
        where: debtsWhere,
        select: { balance: true }
      }),
      prisma.saleItem.findMany({
        where: { sale: where },
        select: {
          productId: true,
          quantity: true,
          lineTotal: true,
          product: { select: { name: true } },
          sale: { select: { createdAt: true } }
        }
      })
    ]);

    const totals = {
      totalSales: 0,
      totalPaid: 0,
      totalDue: 0,
      saleCount: sales.length
    };

    const byMethodMap = new Map();
    const dailyMap = new Map();
    const customerMap = new Map();
    const productMap = new Map();

    for (const sale of sales) {
      const amount = Number(sale.totalAmount) || 0;
      totals.totalSales += amount;
      const methodKey = sale.paymentMethod;
      byMethodMap.set(methodKey, (byMethodMap.get(methodKey) || 0) + amount);

      if (sale.customerName) {
        const current = customerMap.get(sale.customerName) || { totalSales: 0, saleCount: 0 };
        customerMap.set(sale.customerName, {
          totalSales: current.totalSales + amount,
          saleCount: current.saleCount + 1
        });
      }

      const dayKey = sale.createdAt.toISOString().slice(0, 10);
      const dayRow = dailyMap.get(dayKey) || { totalSales: 0, saleCount: 0 };
      dailyMap.set(dayKey, {
        totalSales: dayRow.totalSales + amount,
        saleCount: dayRow.saleCount + 1
      });
    }

    for (const debt of debts) {
      totals.totalDue += Number(debt.balance) || 0;
    }
    totals.totalPaid = Math.max(0, totals.totalSales - totals.totalDue);

    for (const item of items) {
      const key = item.productId;
      const current = productMap.get(key) || {
        name: item.product?.name || key,
        totalQty: 0,
        totalSales: 0
      };
      productMap.set(key, {
        name: current.name,
        totalQty: current.totalQty + item.quantity,
        totalSales: current.totalSales + Number(item.lineTotal || 0)
      });
    }

    const byMethod = Array.from(byMethodMap.entries()).map(([method, totalSales]) => ({
      paymentMethod: method,
      totalSales
    }));

    const dailyTotals = Array.from(dailyMap.entries())
      .map(([day, data]) => ({ day, totalSales: data.totalSales, saleCount: data.saleCount }))
      .sort((a, b) => a.day.localeCompare(b.day));

    const topCustomers = Array.from(customerMap.entries())
      .map(([name, data]) => ({ name, totalSales: data.totalSales, saleCount: data.saleCount }))
      .sort((a, b) => b.totalSales - a.totalSales)
      .slice(0, 5);

    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.totalSales - a.totalSales)
      .slice(0, 5);

    return res.json({
      totals,
      byMethod,
      dailyTotals,
      topCustomers,
      topProducts
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
