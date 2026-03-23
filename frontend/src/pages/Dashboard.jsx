import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { useAuthContext } from "../routes/AuthProvider.jsx";
import api from "../lib/api.js";
import LoadingState from "../components/LoadingState.jsx";
import { formatMoney } from "../lib/format.js";
import Icon from "../components/Icon.jsx";
import {
  getBusinessProfile,
  setBusinessProfile,
  getProducts,
  upsertProducts,
  getDebts,
  upsertDebts,
  getSales
} from "../lib/offlineDb.js";

const quickActions = [
  { title: "New sale", subtitle: "Cash, transfer, POS", tone: "primary", to: "/sales" },
  { title: "Add stock", subtitle: "Restock in seconds", tone: "secondary", to: "/inventory" },
  { title: "Records", subtitle: "Track every sale", tone: "accent", to: "/records" },
  { title: "Debtors", subtitle: "Collect balances", tone: "danger", to: "/debts" }
];

function getTodayRange() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

function getWeekRange() {
  const start = new Date();
  const day = start.getDay();
  const diff = (day + 6) % 7;
  start.setDate(start.getDate() - diff);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

const lowStockThreshold = 5;

function buildOfflineSummary(sales, range) {
  const totals = { totalSales: 0, totalPaid: 0, totalDue: 0, saleCount: 0 };
  const byMethodMap = new Map();
  sales.forEach((sale) => {
    const createdAt = new Date(sale.createdAt);
    if (createdAt < range.start || createdAt > range.end) return;
    const amount = Number(sale.totalAmount || 0);
    totals.totalSales += amount;
    totals.saleCount += 1;
    const method = sale.paymentMethod || "UNKNOWN";
    byMethodMap.set(method, (byMethodMap.get(method) || 0) + amount);
  });
  totals.totalPaid = totals.totalSales;
  const byMethod = Array.from(byMethodMap.entries()).map(([paymentMethod, totalSales]) => ({
    paymentMethod,
    totalSales
  }));
  return { totals, byMethod };
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuthContext();
  const isAdmin = user?.role === "ADMIN";
  const businessQuery = useQuery({
    queryKey: ["business-profile", isAdmin ? "admin" : "public"],
    queryFn: async () => {
      try {
        const response = await api.get(
          isAdmin ? "/api/business-profile" : "/api/business-profile/public"
        );
        await setBusinessProfile(response.data.profile);
        return response.data.profile;
      } catch (error) {
        return getBusinessProfile();
      }
    }
  });

  const productsQuery = useQuery({
    queryKey: ["products"],
    queryFn: async () => {
      try {
        const response = await api.get("/api/products");
        await upsertProducts(response.data.items || []);
        return response.data.items;
      } catch (error) {
        return getProducts();
      }
    }
  });

  const debtsQuery = useQuery({
    queryKey: ["debts"],
    queryFn: async () => {
      try {
        const response = await api.get("/api/debts");
        await upsertDebts(response.data.items || []);
        return response.data.items;
      } catch (error) {
        return getDebts();
      }
    }
  });

  const todayRange = getTodayRange();
  const weekRange = getWeekRange();

  const todaySummaryQuery = useQuery({
    queryKey: ["report", "today", isAdmin ? "me" : "all"],
    queryFn: async () => {
      try {
        const params = new URLSearchParams({
          startDate: todayRange.start.toISOString(),
          endDate: todayRange.end.toISOString(),
          ...(isAdmin ? { scope: "me" } : {})
        });
        const response = await api.get(`/api/reports/sales-summary?${params.toString()}`);
        return response.data;
      } catch (error) {
        const cached = await getSales();
        return buildOfflineSummary(cached, todayRange);
      }
    }
  });

  const weekSummaryQuery = useQuery({
    queryKey: ["report", "week", isAdmin ? "me" : "all"],
    queryFn: async () => {
      try {
        const params = new URLSearchParams({
          startDate: weekRange.start.toISOString(),
          endDate: weekRange.end.toISOString(),
          ...(isAdmin ? { scope: "me" } : {})
        });
        const response = await api.get(`/api/reports/sales-summary?${params.toString()}`);
        return response.data;
      } catch (error) {
        const cached = await getSales();
        return buildOfflineSummary(cached, weekRange);
      }
    }
  });

  const advancedQuery = useQuery({
    queryKey: ["report", "advanced", isAdmin ? "me" : "all"],
    queryFn: async () => {
      try {
        const params = new URLSearchParams({
          startDate: weekRange.start.toISOString(),
          endDate: weekRange.end.toISOString(),
          deadStockWindow: "30",
          forecastWindow: "7",
          ...(isAdmin ? { scope: "me" } : {})
        });
        const response = await api.get(`/api/reports/advanced?${params.toString()}`);
        return response.data;
      } catch (error) {
        return { deadStock: [] };
      }
    }
  });

  const products = productsQuery.data || [];
  const debts = debtsQuery.data || [];

  const todayTotals = todaySummaryQuery.data?.totals || {
    totalSales: 0,
    totalPaid: 0,
    totalDue: 0,
    saleCount: 0
  };
  const weekTotals = weekSummaryQuery.data?.totals || {
    totalSales: 0,
    totalPaid: 0,
    totalDue: 0,
    saleCount: 0
  };

  const lowStockCount = useMemo(() => {
    return products.filter(
      (product) => product.quantityInStock <= product.lowStockThreshold
    ).length;
  }, [products]);

  const lowStockItems = useMemo(() => {
    return products
      .filter((product) => product.quantityInStock <= lowStockThreshold)
      .sort((a, b) => a.quantityInStock - b.quantityInStock)
      .slice(0, 5);
  }, [products]);

  const topDebtors = useMemo(() => {
    return debts
      .filter((debt) => Number(debt.balance) > 0)
      .sort((a, b) => Number(b.balance) - Number(a.balance))
      .slice(0, 3);
  }, [debts]);

  const deadStock = advancedQuery.data?.deadStock || [];

  if (
    businessQuery.isLoading ||
    productsQuery.isLoading ||
    debtsQuery.isLoading ||
    todaySummaryQuery.isLoading ||
    weekSummaryQuery.isLoading ||
    advancedQuery.isLoading
  ) {
    return <LoadingState label="Loading dashboard..." />;
  }

  if (
    businessQuery.isError ||
    productsQuery.isError ||
    debtsQuery.isError ||
    todaySummaryQuery.isError ||
    weekSummaryQuery.isError ||
    advancedQuery.isError
  ) {
    return (
      <div className="kb-panel p-8 text-sm text-slate-600">
        Unable to load dashboard data. Please refresh.
      </div>
    );
  }

  const businessName = isAdmin
    ? businessQuery.data?.businessName?.trim() || "Add business name"
    : businessQuery.data?.businessName?.trim() || "KudiBase";

  return (
    <div className="space-y-5">
      <div className="kb-hero p-6 shadow-sm dark:bg-slate-900 dark:text-slate-100">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="kb-title">Dashboard</h1>
            <p className="mt-1 text-sm text-slate-600">
              Overview of sales, inventory, and debts.
            </p>
          </div>
          {isAdmin ? (
            <button
              type="button"
              onClick={() => navigate("/admin")}
              className="rounded-full border border-emerald-100 bg-white px-4 py-2 text-sm text-slate-600 transition hover:bg-emerald-50 dark:bg-slate-900/70 dark:text-slate-200"
            >
              {businessName}
            </button>
          ) : (
            <div className="rounded-full border border-emerald-100 bg-white px-4 py-2 text-sm text-slate-600 dark:bg-slate-900/70 dark:text-slate-200">
              {businessName}
            </div>
          )}
        </div>
      </div>

      <section className="kb-surface p-4 sm:p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Quick actions</h2>
          <span className="text-xs text-slate-500">Shortcuts</span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {quickActions.map((action) => {
            const tone =
              action.tone === "primary"
                ? "bg-emerald-700 text-white"
                : action.tone === "secondary"
                ? "bg-amber-100 text-amber-900"
                : action.tone === "danger"
                ? "bg-rose-500 text-white"
                : "bg-emerald-100 text-emerald-900";
            return (
              <Link
                key={action.title}
                to={action.to}
                className={`rounded-2xl p-4 shadow-sm transition hover:-translate-y-0.5 ${tone}`}
              >
                <div className="text-sm font-semibold">{action.title}</div>
                <div className="mt-1 text-xs opacity-80">{action.subtitle}</div>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="kb-surface p-5 shadow-sm">
          <div className="text-xs uppercase text-slate-400">Today sales</div>
          <div className="mt-2 text-2xl font-semibold">
            {formatMoney(todayTotals.totalSales)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {todayTotals.saleCount} transactions
          </div>
        </div>
        <div className="kb-surface p-5 shadow-sm">
          <div className="text-xs uppercase text-slate-400">Today cash</div>
          <div className="mt-2 text-2xl font-semibold">
            {formatMoney(todayTotals.totalPaid)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Collected</div>
        </div>
        <div className="kb-surface p-5 shadow-sm">
          <div className="text-xs uppercase text-slate-400">Today debts</div>
          <div className="mt-2 text-2xl font-semibold">
            {formatMoney(todayTotals.totalDue)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Outstanding</div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="kb-surface p-5 shadow-sm">
          <div className="text-xs uppercase text-slate-400">Week sales</div>
          <div className="mt-2 text-2xl font-semibold">
            {formatMoney(weekTotals.totalSales)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {weekTotals.saleCount} transactions
          </div>
        </div>
        <div className="kb-surface p-5 shadow-sm">
          <div className="text-xs uppercase text-slate-400">Week cash</div>
          <div className="mt-2 text-2xl font-semibold">
            {formatMoney(weekTotals.totalPaid)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Collected</div>
        </div>
        <div className="kb-surface p-5 shadow-sm">
          <div className="text-xs uppercase text-slate-400">Week debts</div>
          <div className="mt-2 text-2xl font-semibold">
            {formatMoney(weekTotals.totalDue)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Outstanding</div>
        </div>
      </div>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="kb-surface p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Low stock items</h2>
            <span className="text-xs text-slate-500">{lowStockCount} items</span>
          </div>
          <div className="mt-4 space-y-3">
            {lowStockItems.length === 0 ? (
              <div className="text-sm text-slate-500">No low stock items.</div>
            ) : (
              lowStockItems.map((product) => (
                <div key={product.id} className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {product.name}
                    </div>
                    <div className="text-xs text-slate-500">{product.sku}</div>
                  </div>
                  <div className="text-xs text-amber-700">
                    {product.quantityInStock} left
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="kb-surface p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Top debtors</h2>
            <Link
              to="/debts"
              className="text-sm font-semibold text-slate-700 hover:text-slate-900"
            >
              View all
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {topDebtors.length === 0 ? (
              <div className="text-sm text-slate-500">
                No outstanding balances.
              </div>
            ) : (
              topDebtors.map((debt) => (
                <div key={debt.id} className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {debt.customerName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {debt.phone || "No phone"}
                    </div>
                  </div>
                  <div className="text-sm font-semibold">
                    {formatMoney(debt.balance)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      <section className="kb-surface p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Dead stock alerts</h2>
          <span className="text-xs text-slate-500">30 days</span>
        </div>
        <div className="mt-4 space-y-3">
          {deadStock.length === 0 ? (
            <div className="text-sm text-slate-500">No stale inventory detected.</div>
          ) : (
            deadStock.map((item) => (
              <div key={item.id} className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{item.name}</div>
                  <div className="text-xs text-slate-500">
                    {item.stock} in stock
                  </div>
                </div>
                <div className="text-xs text-amber-700">
                  {item.days >= 999 ? "Never sold" : `${item.days} days`}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

    </div>
  );
}
