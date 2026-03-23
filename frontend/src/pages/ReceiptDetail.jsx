import { useMemo, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import api from "../lib/api.js";
import { formatMoney } from "../lib/format.js";
import LoadingState from "../components/LoadingState.jsx";
import Icon from "../components/Icon.jsx";
import { useAuthContext } from "../routes/AuthProvider.jsx";
import {
  getSale,
  getBusinessProfile,
  setBusinessProfile
} from "../lib/offlineDb.js";

export default function ReceiptDetail() {
  const { id } = useParams();
  const printRef = useRef(null);
  const { user } = useAuthContext();
  const isAdmin = user?.role === "ADMIN";

  const saleQuery = useQuery({
    queryKey: ["sale", id],
    queryFn: async () => {
      if (!id) return null;
      if (!navigator.onLine || String(id).startsWith("local-")) {
        return getSale(id);
      }
      try {
        const response = await api.get(`/api/sales/${id}`);
        return response.data.sale;
      } catch (error) {
        return getSale(id);
      }
    }
  });

  const profileQuery = useQuery({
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

  const downloadPdf = async () => {
    if (!printRef.current) return;
    const canvas = await html2canvas(printRef.current, { scale: 2 });
    const imgData = canvas.toDataURL("image/png");
    const pdf = new jsPDF("p", "pt", "a4");
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const ratio = Math.min(pageWidth / canvas.width, pageHeight / canvas.height);
    const width = canvas.width * ratio;
    const height = canvas.height * ratio;
    const x = (pageWidth - width) / 2;
    const y = 24;
    pdf.addImage(imgData, "PNG", x, y, width, height);
    pdf.save(`receipt-${id}.pdf`);
  };

  const sale = saleQuery.data;
  const profile = profileQuery.data;
  const businessName = profile?.businessName || "KudiBase Store";
  const businessInitial = businessName.trim()[0]?.toUpperCase() || "K";
  const totals = useMemo(() => {
    if (!sale) return { total: 0, paid: 0, due: 0 };
    const total = Number(sale.totalAmount) || 0;
    const paid = sale.paymentMethod === "PAY_LATER" ? 0 : total;
    const due = Math.max(total - paid, 0);
    return { total, paid, due };
  }, [sale]);

  if (saleQuery.isLoading) {
    return <LoadingState label="Loading receipt..." />;
  }

  if (!sale) {
    return (
      <div className="kb-panel p-8 text-sm text-slate-600">
        Receipt not found.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/receipts"
            className="kb-button-outline inline-flex items-center gap-2 px-3 py-2 text-sm"
          >
            <Icon name="chevron.left" size={16} />
            Back
          </Link>
          <div>
            <h1 className="kb-title">Receipt</h1>
            <p className="mt-1 text-sm text-slate-600">Share your receipt</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="kb-button-outline inline-flex items-center gap-2 px-4 py-2 text-sm"
          >
            <Icon name="printer" size={16} />
            Print
          </button>
          <button
            type="button"
            onClick={downloadPdf}
            className="kb-button-outline inline-flex items-center gap-2 px-4 py-2 text-sm"
          >
            <Icon name="arrow.down.to.line" size={16} />
            Download
          </button>
        </div>
      </div>

      <div className="kb-surface p-6 shadow-sm">
        <div ref={printRef} className="print-area space-y-6 text-sm">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              {profile?.logoUrl ? (
                <img
                  src={profile.logoUrl}
                  alt={businessName}
                  className="h-11 w-11 rounded-xl object-cover"
                />
              ) : (
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-200/70 text-emerald-900 font-semibold">
                  {businessInitial}
                </div>
              )}
              <div className="flex-1">
                <div className="text-base font-semibold">{businessName}</div>
                <div className="text-xs text-slate-500">POS Receipt</div>
                {profile?.address ? (
                  <div className="text-xs text-slate-500">{profile.address}</div>
                ) : null}
                {profile?.phone ? (
                  <div className="text-xs text-slate-500">{profile.phone}</div>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap gap-4 border-t border-[#EFE7DA] pt-3 dark:border-slate-700">
              <div className="min-w-[120px] flex-1">
                <div className="kb-label">Receipt No.</div>
                <div className="text-xs text-slate-800 dark:text-slate-200">
                  {sale.receipt?.receiptNumber}
                </div>
              </div>
              <div className="min-w-[120px] flex-1">
                <div className="kb-label">Date</div>
                <div className="text-xs text-slate-800 dark:text-slate-200">
                  {new Date(sale.createdAt).toLocaleString()}
                </div>
              </div>
              <div className="min-w-[120px] flex-1">
                <div className="kb-label">Customer name</div>
                <div className="text-xs text-slate-800 dark:text-slate-200">
                  {sale.customerName || "Walk-in customer"}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-[#EFE7DA] pb-2 dark:border-slate-700">
              <div className="kb-label">Items</div>
              <div className="kb-label">Total</div>
            </div>
            {sale.items.map((item) => (
              <div key={item.id} className="flex items-start justify-between">
                <div className="space-y-1">
                  <div className="text-sm text-slate-900 dark:text-slate-100">
                    {item.product?.name || item.productId}
                  </div>
                  <div className="text-xs text-slate-500">
                    {item.quantity} x {formatMoney(item.unitPriceSnapshot)}
                  </div>
                </div>
                <div className="text-sm text-slate-900 dark:text-slate-100">
                  {formatMoney(item.lineTotal)}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2 border-t border-[#E6E0D3] pt-3 dark:border-slate-700">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Total</span>
              <span className="text-slate-900 dark:text-slate-100">
                {formatMoney(totals.total)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Paid</span>
              <span className="text-slate-900 dark:text-slate-100">
                {formatMoney(totals.paid)}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-[#EFE7DA] pt-2 text-xs text-slate-700 dark:border-slate-700">
              <span>Balance due</span>
              <span className="text-slate-900 dark:text-slate-100">
                {formatMoney(totals.due)}
              </span>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#E6E0D3] pt-3 text-xs text-slate-600 dark:border-slate-700">
            <div className="flex items-center justify-between">
              <span>Payment method</span>
              <span className="text-slate-900 dark:text-slate-100">{sale.paymentMethod}</span>
            </div>
            {sale.debt?.dueDate ? (
              <div className="flex items-center justify-between">
                <span>Due date</span>
                <span className="text-slate-900 dark:text-slate-100">
                  {new Date(sale.debt.dueDate).toLocaleDateString()}
                </span>
              </div>
            ) : null}
            {sale.debt ? (
              <div className="flex items-center justify-between">
                <span>Balance due</span>
                <span className="text-slate-900 dark:text-slate-100">
                  {formatMoney(sale.debt.balance)}
                </span>
              </div>
            ) : null}
            {totals.due > 0 && profile?.bankName && profile?.accountNumber ? (
              <div className="flex items-center justify-between">
                <span>Pay to</span>
                <span className="text-slate-900 dark:text-slate-100">
                  {profile.bankName} {profile.accountNumber}
                  {profile.accountName ? ` (${profile.accountName})` : ""}
                </span>
              </div>
            ) : null}
            <div className="h-px bg-[#EFE7DA] dark:bg-slate-700" />
            <div className="text-sm text-slate-900 dark:text-slate-100">
              Thank you for patronising us!
            </div>
            <div className="flex items-center gap-2 pt-1 text-xs text-slate-500">
              <img
                src="/kudibase_logo.png"
                alt="KudiBase"
                className="h-5 w-5 rounded object-cover"
              />
              Generated by KudiBase App
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={downloadPdf}
        className="kb-button w-full px-4 py-3 text-sm"
      >
        Share receipt
      </button>
    </div>
  );
}
