import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import api from "../lib/api.js";
import { formatMoney } from "../lib/format.js";
import LoadingState from "../components/LoadingState.jsx";
import Icon from "../components/Icon.jsx";
import { getSales, upsertSales } from "../lib/offlineDb.js";

const paymentOptions = ["ALL", "CASH", "TRANSFER", "POS", "PAY_LATER"];
const rangeOptions = ["today", "week", "month", "custom"];
const forecastOptions = [7, 30];
const deadStockOptions = [30, 60, 90];

function formatDate(value) {
  return new Date(value).toLocaleDateString("en-NG", {
    day: "2-digit",
    month: "short"
  });
}

function formatDateLabel(date) {
  return date.toLocaleDateString("en-NG", { day: "2-digit", month: "short" });
}

function getRangeWindow(range, customStart, customEnd) {
  const now = new Date();
  if (range === "today") {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    return { start, end };
  }
  if (range === "week") {
    const start = new Date(now);
    const day = start.getDay();
    const diff = (day + 6) % 7;
    start.setDate(start.getDate() - diff);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return { start, end };
  }
  if (range === "month") {
    const start = new Date(now);
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setMonth(start.getMonth() + 1);
    end.setDate(0);
    end.setHours(23, 59, 59, 999);
    return { start, end };
  }
  return { start: customStart, end: customEnd };
}

function buildOfflineSummary(sales, rangeWindow) {
  const totals = { totalSales: 0, totalPaid: 0, totalDue: 0, saleCount: 0 };
  const byMethodMap = new Map();
  const dailyMap = new Map();
  const customerMap = new Map();

  sales.forEach((sale) => {
    const createdAt = new Date(sale.createdAt);
    if (createdAt < rangeWindow.start || createdAt > rangeWindow.end) {
      return;
    }
    const amount = Number(sale.totalAmount || 0);
    totals.totalSales += amount;
    totals.saleCount += 1;
    const methodKey = sale.paymentMethod || "UNKNOWN";
    byMethodMap.set(methodKey, (byMethodMap.get(methodKey) || 0) + amount);

    if (sale.customerName) {
      const current = customerMap.get(sale.customerName) || { totalSales: 0, saleCount: 0 };
      customerMap.set(sale.customerName, {
        totalSales: current.totalSales + amount,
        saleCount: current.saleCount + 1
      });
    }

    const dayKey = createdAt.toISOString().slice(0, 10);
    const dayRow = dailyMap.get(dayKey) || { totalSales: 0, saleCount: 0 };
    dailyMap.set(dayKey, {
      totalSales: dayRow.totalSales + amount,
      saleCount: dayRow.saleCount + 1
    });
  });

  const byMethod = Array.from(byMethodMap.entries()).map(([paymentMethod, totalSales]) => ({
    paymentMethod,
    totalSales
  }));

  const dailyTotals = Array.from(dailyMap.entries())
    .map(([day, data]) => ({ day, totalSales: data.totalSales, saleCount: data.saleCount }))
    .sort((a, b) => a.day.localeCompare(b.day));

  const topCustomers = Array.from(customerMap.entries())
    .map(([name, data]) => ({ name, totalSales: data.totalSales, saleCount: data.saleCount }))
    .sort((a, b) => b.totalSales - a.totalSales)
    .slice(0, 5);

  totals.totalDue = 0;
  totals.totalPaid = totals.totalSales;

  return {
    totals,
    byMethod,
    dailyTotals,
    topCustomers,
    topProducts: []
  };
}

export default function Records() {
  const tableRef = useRef(null);
  const [range, setRange] = useState("today");
  const [customStart, setCustomStart] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 7);
    date.setHours(0, 0, 0, 0);
    return date;
  });
  const [customEnd, setCustomEnd] = useState(() => {
    const date = new Date();
    date.setHours(23, 59, 59, 999);
    return date;
  });
  const [paymentMethod, setPaymentMethod] = useState("ALL");
  const [search, setSearch] = useState("");
  const [forecastWindow, setForecastWindow] = useState(7);
  const [deadStockWindow, setDeadStockWindow] = useState(30);

  const rangeWindow = useMemo(
    () => getRangeWindow(range, customStart, customEnd),
    [range, customStart, customEnd]
  );

  const salesQuery = useQuery({
    queryKey: ["sales"],
    queryFn: async () => {
      try {
        const response = await api.get("/api/sales");
        await upsertSales(response.data.items || []);
        return response.data.items;
      } catch (error) {
        return getSales();
      }
    }
  });

  const reportQuery = useQuery({
    queryKey: ["sales-summary", rangeWindow.start.toISOString(), rangeWindow.end.toISOString()],
    queryFn: async () => {
      try {
        const params = new URLSearchParams({
          startDate: rangeWindow.start.toISOString(),
          endDate: rangeWindow.end.toISOString()
        });
        const response = await api.get(`/api/reports/sales-summary?${params.toString()}`);
        return response.data;
      } catch (error) {
        const cached = await getSales();
        return buildOfflineSummary(cached, rangeWindow);
      }
    },
    placeholderData: (prev) => prev
  });

  const advancedQuery = useQuery({
    queryKey: [
      "sales-advanced",
      rangeWindow.start.toISOString(),
      rangeWindow.end.toISOString(),
      forecastWindow,
      deadStockWindow
    ],
    queryFn: async () => {
      try {
        const params = new URLSearchParams({
          startDate: rangeWindow.start.toISOString(),
          endDate: rangeWindow.end.toISOString(),
          forecastWindow: String(forecastWindow),
          deadStockWindow: String(deadStockWindow)
        });
        const response = await api.get(`/api/reports/advanced?${params.toString()}`);
        return response.data;
      } catch (error) {
        return {
          topRepeatCustomers: [],
          avgDaysToPay: null,
          forecast: null,
          deadStock: []
        };
      }
    },
    placeholderData: (prev) => prev
  });

  const sales = salesQuery.data || [];
  const report = reportQuery.data;
  const advanced = advancedQuery.data;

  const filteredSales = useMemo(() => {
    const term = search.trim().toLowerCase();
    return sales.filter((sale) => {
      const createdAt = new Date(sale.createdAt);
      if (createdAt < rangeWindow.start || createdAt > rangeWindow.end) {
        return false;
      }
      if (paymentMethod !== "ALL" && sale.paymentMethod !== paymentMethod) {
        return false;
      }
      if (!term) return true;
      const receipt = sale.receipt?.receiptNumber || "";
      const name = sale.customerName || "";
      const method = sale.paymentMethod || "";
      return (
        receipt.toLowerCase().includes(term) ||
        name.toLowerCase().includes(term) ||
        method.toLowerCase().includes(term)
      );
    });
  }, [sales, rangeWindow, paymentMethod, search]);

  const escapeCsv = (value) => {
    const text = String(value ?? "");
    return `"${text.split("\"").join("\"\"")}"`;
  };

  const exportCsv = () => {
    const headers = ["Receipt", "Customer", "Payment", "Total", "Date"];
    const rows = filteredSales.map((sale) => [
      sale.receipt?.receiptNumber || "",
      sale.customerName || "Walk-in",
      sale.paymentMethod,
      sale.totalAmount,
      sale.createdAt
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCsv).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "kudibase-records.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = async () => {
    if (!tableRef.current) return;
    const canvas = await html2canvas(tableRef.current, { scale: 2 });
    const imgData = canvas.toDataURL("image/png");
    const pdf = new jsPDF("p", "pt", "a4");
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const ratio = Math.min(pageWidth / canvas.width, pageHeight / canvas.height);
    const width = canvas.width * ratio;
    const height = canvas.height * ratio;
    pdf.addImage(imgData, "PNG", 24, 24, width, height);
    pdf.save("kudibase-records.pdf");
  };

  if (salesQuery.isLoading || reportQuery.isLoading || advancedQuery.isLoading) {
    return <LoadingState label="Loading records..." />;
  }
  if (salesQuery.isError || reportQuery.isError || advancedQuery.isError) {
    return (
      <div className="kb-panel p-8 text-sm text-slate-600">
        Unable to load records. Please refresh.
      </div>
    );
  }

  const totals = report?.totals || {
    totalSales: 0,
    totalPaid: 0,
    totalDue: 0,
    saleCount: 0
  };

  const paymentMix = report?.byMethod || [];
  const topProducts = report?.topProducts || [];
  const topCustomers = report?.topCustomers || [];
  const dailyTotals = report?.dailyTotals || [];
  const topRepeatCustomers = advanced?.topRepeatCustomers || [];
  const avgDaysToPay = advanced?.avgDaysToPay || null;
  const forecast = advanced?.forecast || null;
  const deadStock = advanced?.deadStock || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="kb-title">Sales records</h1>
        <p className="mt-1 text-sm text-slate-600">
          Track every transaction and payment method.
        </p>
      </div>

      <section className="kb-surface p-4 sm:p-6 shadow-sm">
        <div className="flex flex-wrap gap-2">
          {rangeOptions.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setRange(value)}
              className={`rounded-full border px-4 py-2 text-xs font-semibold transition ${
                range === value
                  ? "bg-emerald-700 text-white border-emerald-700"
                  : "border-slate-200 text-slate-700 hover:bg-emerald-50"
              }`}
            >
              {value === "today"
                ? "Today"
                : value === "week"
                ? "This week"
                : value === "month"
                ? "This month"
                : "Custom"}
            </button>
          ))}
        </div>

        {range === "custom" ? (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div>
              <label className="kb-label">From</label>
              <input
                type="date"
                value={customStart.toISOString().slice(0, 10)}
                onChange={(event) => {
                  const date = new Date(event.target.value);
                  date.setHours(0, 0, 0, 0);
                  setCustomStart(date);
                }}
                className="kb-input mt-2"
              />
            </div>
            <div>
              <label className="kb-label">To</label>
              <input
                type="date"
                value={customEnd.toISOString().slice(0, 10)}
                onChange={(event) => {
                  const date = new Date(event.target.value);
                  date.setHours(23, 59, 59, 999);
                  setCustomEnd(date);
                }}
                className="kb-input mt-2"
              />
            </div>
          </div>
        ) : null}

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <div className="kb-panel p-4">
            <div className="text-xs uppercase text-slate-400">Total sales</div>
            <div className="mt-2 text-lg font-semibold">
              {formatMoney(totals.totalSales)}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {totals.saleCount} transactions
            </div>
          </div>
          <div className="kb-panel p-4">
            <div className="text-xs uppercase text-slate-400">Cash in</div>
            <div className="mt-2 text-lg font-semibold">
              {formatMoney(totals.totalPaid)}
            </div>
            <div className="mt-1 text-xs text-slate-500">Collected</div>
          </div>
          <div className="kb-panel p-4">
            <div className="text-xs uppercase text-slate-400">Outstanding</div>
            <div className="mt-2 text-lg font-semibold">
              {formatMoney(totals.totalDue)}
            </div>
            <div className="mt-1 text-xs text-slate-500">Pay later</div>
          </div>
        </div>
      </section>

      <section className="kb-surface p-4 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 md:max-w-md">
            <Icon name="search" size={18} className="text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by receipt, customer, or payment method"
              className="w-full bg-transparent text-sm focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {paymentOptions.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setPaymentMethod(option)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  paymentMethod === option
                    ? "bg-emerald-700 text-white border-emerald-700"
                    : "border-slate-200 text-slate-600 hover:bg-emerald-50"
                }`}
              >
                {option.replace("_", " ")}
              </button>
            ))}
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
            <button
              type="button"
              onClick={exportCsv}
              className="kb-button-outline inline-flex w-full items-center justify-center gap-2 px-4 py-2 text-sm sm:w-auto"
            >
              <Icon name="arrow.down.to.line" size={16} />
              Export CSV
            </button>
            <button
              type="button"
              onClick={exportPdf}
              className="kb-button inline-flex w-full items-center justify-center gap-2 px-4 py-2 text-sm sm:w-auto"
            >
              <Icon name="arrow.down.to.line" size={16} />
              Export PDF
            </button>
          </div>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="kb-surface p-4 sm:p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Payment mix</h2>
            <span className="text-xs text-slate-500">By method</span>
          </div>
          <div className="mt-4 space-y-3">
            {paymentMix.length === 0 ? (
              <div className="text-sm text-slate-500">No data yet.</div>
            ) : (
              paymentMix.map((row) => (
                <div key={row.paymentMethod} className="flex items-center justify-between">
                  <div className="text-sm text-slate-700">
                    {row.paymentMethod.replace("_", " ")}
                  </div>
                  <div className="text-sm font-semibold">
                    {formatMoney(row.totalSales)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="kb-surface p-4 sm:p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Top customers</h2>
            <span className="text-xs text-slate-500">By revenue</span>
          </div>
          <div className="mt-4 space-y-3">
            {topCustomers.length === 0 ? (
              <div className="text-sm text-slate-500">No customer data.</div>
            ) : (
              topCustomers.map((customer) => (
                <div key={customer.name} className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {customer.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {customer.saleCount} sales
                    </div>
                  </div>
                  <div className="text-sm font-semibold">
                    {formatMoney(customer.totalSales)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="kb-surface p-4 sm:p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Top products</h2>
            <span className="text-xs text-slate-500">By sales</span>
          </div>
          <div className="mt-4 space-y-3">
            {topProducts.length === 0 ? (
              <div className="text-sm text-slate-500">No product data.</div>
            ) : (
              topProducts.map((item) => (
                <div key={item.name} className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {item.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {item.totalQty} sold
                    </div>
                  </div>
                  <div className="text-sm font-semibold">
                    {formatMoney(item.totalSales)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="kb-surface p-4 sm:p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Sales trend</h2>
            <span className="text-xs text-slate-500">Daily totals</span>
          </div>
          <div className="mt-4 space-y-2">
            {dailyTotals.length === 0 ? (
              <div className="text-sm text-slate-500">No trend data.</div>
            ) : (
              dailyTotals.map((row) => (
                <div key={row.day} className="flex items-center justify-between text-sm">
                  <span>{formatDate(row.day)}</span>
                  <span className="font-semibold">
                    {formatMoney(row.totalSales)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="kb-surface p-4 sm:p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Cashflow forecast</h2>
            <div className="flex gap-2">
              {forecastOptions.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setForecastWindow(value)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                    forecastWindow === value
                      ? "bg-emerald-700 text-white border-emerald-700"
                      : "border-slate-200 text-slate-600 hover:bg-emerald-50"
                  }`}
                >
                  {value}d
                </button>
              ))}
            </div>
          </div>
          {forecast ? (
            <div className="mt-4 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span>Projected revenue</span>
                <span className="font-semibold">
                  {formatMoney(forecast.projectedRevenue)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Expected cash-in</span>
                <span className="font-semibold">
                  {formatMoney(forecast.projectedPaid)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Likely outstanding</span>
                <span className="font-semibold">
                  {formatMoney(forecast.projectedDue)}
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-4 text-sm text-slate-500">
              Not enough data to forecast yet.
            </div>
          )}
        </div>

        <div className="kb-surface p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Pay later insights</h2>
          </div>
          <div className="mt-4 space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span>Avg days to pay</span>
              <span className="font-semibold">
                {avgDaysToPay ? `${avgDaysToPay} days` : "-"}
              </span>
            </div>
          </div>
          <div className="mt-4 space-y-3">
            <div className="text-xs uppercase text-slate-400">Top repeat buyers</div>
            {topRepeatCustomers.length === 0 ? (
              <div className="text-sm text-slate-500">No repeat buyers yet.</div>
            ) : (
              topRepeatCustomers.map((customer) => (
                <div key={customer.name} className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {customer.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {customer.saleCount} buys
                    </div>
                  </div>
                  <div className="text-sm font-semibold">
                    {formatMoney(customer.totalSales)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      <section className="kb-surface p-4 sm:p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Dead stock</h2>
          <div className="flex gap-2">
            {deadStockOptions.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setDeadStockWindow(value)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                  deadStockWindow === value
                    ? "bg-emerald-700 text-white border-emerald-700"
                    : "border-slate-200 text-slate-600 hover:bg-emerald-50"
                }`}
              >
                {value}d
              </button>
            ))}
          </div>
        </div>
        <div className="mt-4 space-y-3">
          {deadStock.length === 0 ? (
            <div className="text-sm text-slate-500">No stale inventory detected.</div>
          ) : (
            deadStock.map((item) => (
              <div key={item.id} className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {item.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    {item.stock} in stock - {item.days >= 999 ? "Never sold" : String(item.days) + " days"}
                  </div>
                </div>
                <div className="text-xs text-amber-700">Stale</div>
              </div>
            ))
          )}
        </div>
      </section>

      <section ref={tableRef} className="kb-surface shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg font-semibold">Sales history</h2>
        </div>
        {filteredSales.length === 0 ? (
          <div className="px-6 py-10 text-center text-slate-500">
            No sales yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredSales.map((sale) => (
              <div
                key={sale.id}
                className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 hover:bg-emerald-50/40"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {sale.receipt?.receiptNumber || "Sale"}
                  </div>
                  <div className="text-xs text-slate-500">
                    {sale.customerName || "Walk-in customer"} - {sale.paymentMethod} - {formatDate(sale.createdAt)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-semibold">
                    {formatMoney(sale.totalAmount)}
                  </div>
                  {sale.paymentMethod === "PAY_LATER" ? (
                    <div className="text-xs text-amber-700">
                      Due {formatMoney(sale.totalAmount)}
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
