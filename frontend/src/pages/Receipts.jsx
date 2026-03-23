import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import api from "../lib/api.js";
import { formatMoney } from "../lib/format.js";
import LoadingState from "../components/LoadingState.jsx";
import Icon from "../components/Icon.jsx";
import { useAuthContext } from "../routes/AuthProvider.jsx";
import { getSales, setBusinessProfile, upsertSales, getBusinessProfile } from "../lib/offlineDb.js";

export default function Receipts() {
  const { user } = useAuthContext();
  const isAdmin = user?.role === "ADMIN";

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

  if (salesQuery.isLoading) {
    return <LoadingState label="Loading receipts..." />;
  }
  if (salesQuery.isError) {
    return (
      <div className="kb-panel p-8 text-sm text-slate-600">
        Unable to load receipts. Please refresh.
      </div>
    );
  }

  const sales = salesQuery.data || [];
  const profile = profileQuery.data;
  const businessName = profile?.businessName || "KudiBase Store";

  return (
    <div className="space-y-4">
      <section className="kb-surface p-6 shadow-sm">
        <div className="flex items-center gap-3">
          {profile?.logoUrl ? (
            <img
              src={profile.logoUrl}
              alt={businessName}
              className="h-12 w-12 rounded-2xl object-cover"
            />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-200/70 text-emerald-900 font-semibold">
              {businessName.trim()[0]?.toUpperCase() || "K"}
            </div>
          )}
          <div>
            <div className="text-base font-semibold text-slate-900">
              {businessName}
            </div>
            <div className="text-xs text-slate-500">
              {profile?.address || "Sales receipts"}
            </div>
            {profile?.phone ? (
              <div className="text-xs text-slate-500">{profile.phone}</div>
            ) : null}
          </div>
        </div>
      </section>

      <div>
        <h1 className="kb-title">Receipts</h1>
        <p className="mt-1 text-sm text-slate-600">
          View completed sales receipts.
        </p>
      </div>

      <section className="kb-surface shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs uppercase text-slate-400">Receipts</div>
              <h2 className="text-lg font-semibold">Recent receipts</h2>
            </div>
            <div className="text-sm text-slate-500">
              {sales.length} total
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="kb-table-head text-left text-xs uppercase tracking-wide">
              <tr>
                <th className="px-6 py-3">Receipt</th>
                <th className="px-6 py-3">Customer</th>
                <th className="px-6 py-3">Payment</th>
                <th className="px-6 py-3">Total</th>
                <th className="px-6 py-3">Date</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sales.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-8 text-center text-slate-500"
                  >
                    No receipts yet.
                  </td>
                </tr>
              ) : (
                sales.map((sale) => (
                <tr key={sale.id} className="hover:bg-emerald-50/40">
                    <td className="px-6 py-4 font-medium text-slate-900">
                      {sale.receipt?.receiptNumber || "Pending"}
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      {sale.customerName || "Walk-in"}
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      {sale.paymentMethod}
                    </td>
                    <td className="px-6 py-4">
                      {formatMoney(sale.totalAmount)}
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      {new Date(sale.createdAt).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Link
                        to={`/receipts/${sale.id}`}
                        className="kb-button-outline inline-flex items-center gap-1 px-3 py-1 text-xs"
                      >
                        <Icon name="receipt" size={14} />
                        View
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
