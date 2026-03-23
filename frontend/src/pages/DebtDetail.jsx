import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import api from "../lib/api.js";
import { formatMoney } from "../lib/format.js";
import LoadingState from "../components/LoadingState.jsx";
import { useAuthContext } from "../routes/AuthProvider.jsx";
import {
  getBusinessProfile,
  setBusinessProfile,
  getDebt
} from "../lib/offlineDb.js";

const defaultReminderTemplate =
  "Hello {name}, your outstanding balance at {business} is {balance}. Please make payment to {bankName} {accountNumber} ({accountName}).";

function Modal({ title, open, onClose, children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4">
      <div className="kb-surface w-full max-w-lg p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-3 py-1 text-sm text-slate-500 hover:bg-slate-100"
          >
            Close
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

export default function DebtDetail() {
  const { id } = useParams();
  const { user } = useAuthContext();
  const isAdmin = user?.role === "ADMIN";
  const [isReminderOpen, setIsReminderOpen] = useState(false);
  const [reminderDraft, setReminderDraft] = useState("");

  const debtQuery = useQuery({
    queryKey: ["debt", id],
    queryFn: async () => {
      try {
        const response = await api.get(`/api/debts/${id}`);
        return response.data.debt;
      } catch (error) {
        return getDebt(id);
      }
    }
  });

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

  const reminderMessage = useMemo(() => {
    const debt = debtQuery.data;
    const profile = businessQuery.data || {};
    if (!debt) return "";
    const businessName = profile.businessName || "Your Business";
    const bankName = profile.bankName || "Bank";
    const accountNumber = profile.accountNumber || "";
    const accountName = profile.accountName || businessName;
    const template = profile.reminderMessage || defaultReminderTemplate;
    const balanceText = formatMoney(debt.balance);
    return template
      .replace(/\{name\}/gi, debt.customerName || "Customer")
      .replace(/\{balance\}/gi, balanceText)
      .replace(/\{business\}/gi, businessName)
      .replace(/\{bankName\}/gi, bankName)
      .replace(/\{accountNumber\}/gi, accountNumber)
      .replace(/\{accountName\}/gi, accountName);
  }, [businessQuery.data, debtQuery.data]);

  const openReminder = () => {
    const debt = debtQuery.data;
    if (!debt?.phone) {
      toast.error("Customer phone is required for WhatsApp reminders.");
      return;
    }
    setIsReminderOpen(true);
  };

  useEffect(() => {
    if (isReminderOpen) {
      setReminderDraft(reminderMessage);
    }
  }, [isReminderOpen, reminderMessage]);

  if (debtQuery.isLoading) {
    return <LoadingState label="Loading debt..." />;
  }

  const debt = debtQuery.data;
  const payments = debt?.payments || [];
  if (!debt) {
    return (
      <div className="kb-panel p-8 text-sm text-slate-600">
        Debt not found.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="kb-title">Debt detail</h1>
          <p className="mt-1 text-sm text-slate-600">
            {debt.customerName}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={openReminder}
            className="kb-button-outline px-4 py-2 text-sm"
          >
            Send WhatsApp reminder
          </button>
          <Link
            to="/debts"
            className="kb-button px-4 py-2 text-sm"
          >
            Back to debts
          </Link>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <div className="kb-surface p-5 shadow-sm">
          <div className="text-xs uppercase text-slate-400">Total</div>
          <div className="mt-2 text-2xl font-semibold">
            {formatMoney(debt.amountTotal)}
          </div>
        </div>
        <div className="kb-surface p-5 shadow-sm">
          <div className="text-xs uppercase text-slate-400">Paid</div>
          <div className="mt-2 text-2xl font-semibold">
            {formatMoney(debt.amountPaid)}
          </div>
        </div>
        <div className="kb-surface p-5 shadow-sm">
          <div className="text-xs uppercase text-slate-400">Balance</div>
          <div className="mt-2 text-2xl font-semibold">
            {formatMoney(debt.balance)}
          </div>
        </div>
        <div className="kb-surface p-5 shadow-sm">
          <div className="text-xs uppercase text-slate-400">Due date</div>
          <div className="mt-2 text-2xl font-semibold">
            {debt.dueDate ? new Date(debt.dueDate).toLocaleDateString() : "-"}
          </div>
        </div>
      </div>

      <section className="kb-surface shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg font-semibold">Payments</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="kb-table-head text-left text-xs uppercase tracking-wide">
              <tr>
                <th className="px-6 py-3">Amount</th>
                <th className="px-6 py-3">Note</th>
                <th className="px-6 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.length === 0 ? (
                <tr>
                  <td
                    colSpan={3}
                    className="px-6 py-10 text-center text-slate-500"
                  >
                    No payments yet.
                  </td>
                </tr>
              ) : (
                payments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="px-6 py-4">
                      {formatMoney(payment.amount)}
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      {payment.note || "-"}
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      {new Date(payment.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        title="WhatsApp reminder"
        open={isReminderOpen}
        onClose={() => setIsReminderOpen(false)}
      >
        <div className="space-y-4 text-sm text-slate-700">
          <div>
            <div className="text-xs uppercase text-slate-400">Message preview</div>
            <textarea
              rows={5}
              value={reminderDraft}
              onChange={(event) => setReminderDraft(event.target.value)}
              className="kb-textarea mt-2"
            />
          </div>
          <a
            href={`https://wa.me/${debt.phone}?text=${encodeURIComponent(reminderDraft)}`}
            target="_blank"
            rel="noreferrer"
            className="kb-button inline-flex w-full items-center justify-center px-4 py-2 text-sm"
          >
            Send on WhatsApp
          </a>
        </div>
      </Modal>
    </div>
  );
}
