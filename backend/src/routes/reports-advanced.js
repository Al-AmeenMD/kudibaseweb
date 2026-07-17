import { Router } from "express";
import { prisma } from "../db.js";
import { auth } from "../middleware/auth.js";

const router = Router();

router.use(auth);

router.get("/advanced", async (req, res, next) => {
  try {
    const {
      startDate,
      endDate,
      forecastWindow = "7",
      deadStockWindow = "30",
      scope
    } = req.query;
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
    const rangeWhere = role === "ADMIN" && !forceSelf
      ? baseWhere
      : { ...baseWhere, userId: req.user?.userId };

    const debtsWhere = role === "ADMIN" && !forceSelf
      ? baseWhere
      : { ...baseWhere, sale: { userId: req.user?.userId } };

    const forecastDays = Math.max(1, Number(forecastWindow) || 7);
    const forecastStart = new Date();
    forecastStart.setDate(forecastStart.getDate() - forecastDays);

    const [sales, items, debts, recentSales, products] = await Promise.all([
      prisma.sale.findMany({
        where: rangeWhere,
        select: {
          id: true,
          totalAmount: true,
          paymentMethod: true,
          customerName: true,
          createdAt: true
        }
      }),
      prisma.saleItem.findMany({
        where: { sale: rangeWhere },
        select: {
          productId: true,
          quantity: true,
          sale: { select: { createdAt: true } },
          product: { select: { name: true, quantityInStock: true } }
        }
      }),
      prisma.debt.findMany({
        where: debtsWhere,
        include: { payments: true }
      }),
      prisma.sale.findMany({
        where: {
          createdAt: { gte: forecastStart },
          ...(role === "ADMIN" && !forceSelf ? {} : { userId: req.user?.userId })
        },
        select: { totalAmount: true, paymentMethod: true }
      }),
      prisma.product.findMany({
        select: { id: true, name: true, quantityInStock: true }
      })
    ]);

    const repeatMap = new Map();
    const lastPurchase = new Map();

    for (const sale of sales) {
      if (!sale.customerName) continue;
      const current = repeatMap.get(sale.customerName) || { saleCount: 0, totalSales: 0 };
      repeatMap.set(sale.customerName, {
        saleCount: current.saleCount + 1,
        totalSales: current.totalSales + Number(sale.totalAmount || 0)
      });
      const last = lastPurchase.get(sale.customerName);
      if (!last || sale.createdAt > last) {
        lastPurchase.set(sale.customerName, sale.createdAt);
      }
    }

    const topRepeatCustomers = Array.from(repeatMap.entries())
      .filter(([, data]) => data.saleCount > 1)
      .map(([name, data]) => ({
        name,
        saleCount: data.saleCount,
        totalSales: data.totalSales,
        lastPurchase: lastPurchase.get(name)
      }))
      .sort((a, b) => b.saleCount - a.saleCount)
      .slice(0, 5);

    let avgDaysToPay = null;
    if (debts.length > 0) {
      const durations = debts
        .map((debt) => {
          if (!debt.payments || debt.payments.length === 0) return null;
          const lastPayment = debt.payments.reduce((latest, payment) =>
            payment.createdAt > latest ? payment.createdAt : latest
          , debt.payments[0].createdAt);
          const diffMs = lastPayment - debt.createdAt;
          return diffMs > 0 ? diffMs : null;
        })
        .filter(Boolean);

      if (durations.length > 0) {
        const avgMs = durations.reduce((sum, val) => sum + val, 0) / durations.length;
        avgDaysToPay = Math.max(1, Math.round(avgMs / (1000 * 60 * 60 * 24)));
      }
    }



    let recentRevenue = 0;
    let recentDue = 0;
    recentSales.forEach((sale) => {
      const amount = Number(sale.totalAmount || 0);
      recentRevenue += amount;
      if (sale.paymentMethod === "PAY_LATER") {
        recentDue += amount;
      }
    });
    const recentPaid = Math.max(0, recentRevenue - recentDue);

    const forecast = {
      window: forecastDays,
      projectedRevenue: Math.round(recentRevenue),
      projectedPaid: Math.round(recentPaid),
      projectedDue: Math.round(recentDue)
    };

    const deadWindow = Math.max(1, Number(deadStockWindow) || 30);
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - deadWindow);

    const lastSoldMap = new Map();
    for (const item of items) {
      if (!item.productId || !item.sale?.createdAt) continue;
      const last = lastSoldMap.get(item.productId);
      if (!last || item.sale.createdAt > last) {
        lastSoldMap.set(item.productId, item.sale.createdAt);
      }
    }

    const deadStock = [];


    for (const product of products) {
      if (product.quantityInStock <= 0) continue;
      const lastSold = lastSoldMap.get(product.id);
      if (!lastSold || lastSold < cutoff) {
        const days = lastSold
          ? Math.floor((Date.now() - lastSold.getTime()) / (1000 * 60 * 60 * 24))
          : deadWindow + 999;
        deadStock.push({
          id: product.id,
          name: product.name,
          stock: product.quantityInStock,
          days
        });
      }
    }

    deadStock.sort((a, b) => b.days - a.days);

    return res.json({
      topRepeatCustomers,
      avgDaysToPay,
      forecast,
      deadStock: deadStock.slice(0, 8)
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
