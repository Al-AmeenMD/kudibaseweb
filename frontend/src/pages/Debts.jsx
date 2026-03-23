import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import api from "../lib/api.js";
import { formatMoney } from "../lib/format.js";
import LoadingState from "../components/LoadingState.jsx";
import { useAuthContext } from "../routes/AuthProvider.jsx";
import {
  getDebts,
  getBusinessProfile,
  setBusinessProfile,
  upsertDebts
} from "../lib/offlineDb.js";

const emptyDebt = {
  customerName: "",
  phone: "",
  amountTotal: "",
  amountPaid: ""
};

const emptyPayment = {
  amount: "",
  note: ""
};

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

export default function Debts() {
  const queryClient = useQueryClient();
  const { user } = useAuthContext();
  const isAdmin = user?.role === "ADMIN";
  const [isDebtOpen, setIsDebtOpen] = useState(false);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [isReminderOpen, setIsReminderOpen] = useState(false);
  const [selectedDebt, setSelectedDebt] = useState(null);
  const [debtForm, setDebtForm] = useState(emptyDebt);
  const [paymentForm, setPaymentForm] = useState(emptyPayment);
  const [reminderPreview, setReminderPreview] = useState("");
  const [reminderLink, setReminderLink] = useState("");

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

  const createDebt = useMutation({
    mutationFn: async (payload) => {
      if (!navigator.onLine) {
        throw new Error("Offline. Please reconnect to create a debt.");
      }
      const response = await api.post("/api/debts", payload);
      return response.data.debt;
    },
    onSuccess: () => {
      toast.success("Debt created");
      queryClient.invalidateQueries({ queryKey: ["debts"] });
      setDebtForm(emptyDebt);
      setIsDebtOpen(false);
    },
    onError: (error) => {
      const message =
        error?.response?.data?.message || "Unable to create debt.";
      toast.error(message);
    }
  });

  const createPayment = useMutation({
    mutationFn: async ({ id, payload }) => {
      if (!navigator.onLine) {
        throw new Error("Offline. Please reconnect to record a payment.");
      }
      const response = await api.post(`/api/debts/${id}/payments`, payload);
      return response.data;
    },
    onSuccess: () => {
      toast.success("Payment recorded");
      queryClient.invalidateQueries({ queryKey: ["debts"] });
      queryClient.invalidateQueries({ queryKey: ["debt", selectedDebt?.id] });
      setPaymentForm(emptyPayment);
      setIsPaymentOpen(false);
      setSelectedDebt(null);
    },
    onError: (error) => {
      const message =
        error?.response?.data?.message || "Unable to record payment.";
      toast.error(message);
    }
  });

  const debts = debtsQuery.data || [];
  const businessProfile = businessQuery.data || {};

  const totals = useMemo(() => {
    return debts.reduce(
      (acc, debt) => {
        acc.total += Number(debt.amountTotal);
        acc.balance += Number(debt.balance);
        return acc;
      },
      { total: 0, balance: 0 }
    );
  }, [debts]);

  const openPaymentModal = (debt) => {
    setSelectedDebt(debt);
    setPaymentForm(emptyPayment);
    setIsPaymentOpen(true);
  };

  const buildReminderMessage = (debt) => {
    const businessName = businessProfile.businessName || "Your Business";
    const bankName = businessProfile.bankName || "Bank";
    const accountNumber = businessProfile.accountNumber || "";
    const accountName = businessProfile.accountName || businessName;
    const template = businessProfile.reminderMessage || defaultReminderTemplate;
    const balanceText = formatMoney(debt.balance);
    return template
      .replace(/\{name\}/gi, debt.customerName || "Customer")
      .replace(/\{balance\}/gi, balanceText)
      .replace(/\{business\}/gi, businessName)
      .replace(/\{bankName\}/gi, bankName)
      .replace(/\{accountNumber\}/gi, accountNumber)
      .replace(/\{accountName\}/gi, accountName);
  };

  const openReminderModal = (debt) => {
    if (!debt.phone) {
      toast.error("Customer phone is required for WhatsApp reminders.");
      return;
    }
    const message = buildReminderMessage(debt);
    setReminderPreview(message);
    setReminderLink(`https://wa.me/${debt.phone}?text=${encodeURIComponent(message)}`);
    setSelectedDebt(debt);
    setIsReminderOpen(true);
  };

  const submitDebt = (event) => {
    event.preventDefault();
    const payload = {
      customerName: debtForm.customerName.trim(),
      phone: debtForm.phone.trim() || undefined,
      amountTotal: Number(debtForm.amountTotal),
      amountPaid: debtForm.amountPaid ? Number(debtForm.amountPaid) : undefined
    };
    createDebt.mutate(payload);
  };

  const submitPayment = (event) => {
    event.preventDefault();
    const payload = {
      amount: Number(paymentForm.amount),
      note: paymentForm.note?.trim() || undefined
    };
    createPayment.mutate({ id: selectedDebt.id, payload });
  };

  if (debtsQuery.isLoading) {
    return <LoadingState label="Loading debts..." />;
  }
  if (debtsQuery.isError) {
    return (
      <div className="kb-panel p-8 text-sm text-slate-600">
        Unable to load debts. Please refresh.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="kb-title">Debts</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track customer balances and payments.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsDebtOpen(true)}
          className="kb-button w-full px-4 py-2 text-sm sm:w-auto"
        >
          Add debt
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="kb-surface p-5 shadow-sm">
          <div className="text-xs uppercase text-slate-400">Total owed</div>
          <div className="mt-2 text-2xl font-semibold">
            {formatMoney(totals.total)}
          </div>
        </div>
        <div className="kb-surface p-5 shadow-sm">
          <div className="text-xs uppercase text-slate-400">Outstanding</div>
          <div className="mt-2 text-2xl font-semibold">
            {formatMoney(totals.balance)}
          </div>
        </div>
      </div>

      <section className="kb-surface shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg font-semibold">Debt list</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="kb-table-head text-left text-xs uppercase tracking-wide">
              <tr>
                <th className="px-6 py-3">Customer</th>
                <th className="px-6 py-3">Phone</th>
                <th className="px-6 py-3">Balance</th>
                <th className="px-6 py-3">Due date</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {debts.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-10 text-center text-slate-500"
                  >
                    No debts yet.
                  </td>
                </tr>
              ) : (
                debts.map((debt) => (
                  <tr key={debt.id} className="hover:bg-emerald-50/40">
                    <td className="px-6 py-4 font-medium text-slate-900">
                      {debt.customerName}
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      {debt.phone || "-"}
                    </td>
                    <td className="px-6 py-4">
                      {formatMoney(debt.balance)}
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      {debt.dueDate
                        ? new Date(debt.dueDate).toLocaleDateString()
                        : "-"}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-3 py-1 text-xs ${
                          debt.status === "PAID"
                            ? "kb-badge-green"
                            : "kb-badge-amber"
                        }`}
                      >
                        {debt.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="inline-flex gap-2">
                        <Link
                          to={`/debts/${debt.id}`}
                          className="kb-button-outline px-3 py-1 text-xs"
                        >
                          View
                        </Link>
                        <button
                          type="button"
                          onClick={() => openReminderModal(debt)}
                          className="kb-button-outline px-3 py-1 text-xs"
                        >
                          WhatsApp
                        </button>
                        <button
                          type="button"
                          onClick={() => openPaymentModal(debt)}
                          className="kb-button-outline px-3 py-1 text-xs"
                        >
                          Record payment
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        title="Add debt"
        open={isDebtOpen}
        onClose={() => setIsDebtOpen(false)}
      >
        <form onSubmit={submitDebt} className="space-y-4">
          <div>
            <label className="kb-label">Customer name</label>
            <input
              type="text"
              required
              value={debtForm.customerName}
              onChange={(event) =>
                setDebtForm((prev) => ({
                  ...prev,
                  customerName: event.target.value
                }))
              }
              className="kb-input mt-2"
            />
          </div>
          <div>
            <label className="kb-label">Phone</label>
            <input
              type="text"
              value={debtForm.phone}
              onChange={(event) =>
                setDebtForm((prev) => ({ ...prev, phone: event.target.value }))
              }
              className="kb-input mt-2"
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="kb-label">Total amount</label>
              <input
                type="number"
                min="0"
                required
                value={debtForm.amountTotal}
                onChange={(event) =>
                  setDebtForm((prev) => ({
                    ...prev,
                    amountTotal: event.target.value
                  }))
                }
                className="kb-input mt-2"
              />
            </div>
            <div>
              <label className="kb-label">Amount paid</label>
              <input
                type="number"
                min="0"
                value={debtForm.amountPaid}
                onChange={(event) =>
                  setDebtForm((prev) => ({
                    ...prev,
                    amountPaid: event.target.value
                  }))
                }
                className="kb-input mt-2"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={createDebt.isPending}
            className="kb-button w-full px-4 py-2 text-sm disabled:opacity-60"
          >
            {createDebt.isPending ? "Saving..." : "Save debt"}
          </button>
        </form>
      </Modal>

      <Modal
        title="Record payment"
        open={isPaymentOpen}
        onClose={() => setIsPaymentOpen(false)}
      >
        <div className="mb-4 text-sm text-slate-600">
          {selectedDebt?.customerName}
        </div>
        <form onSubmit={submitPayment} className="space-y-4">
          <div>
            <label className="kb-label">Amount</label>
            <input
              type="number"
              min="0"
              required
              value={paymentForm.amount}
              onChange={(event) =>
                setPaymentForm((prev) => ({
                  ...prev,
                  amount: event.target.value
                }))
              }
              className="kb-input mt-2"
            />
          </div>
          <div>
            <label className="kb-label">Note</label>
            <input
              type="text"
              value={paymentForm.note}
              onChange={(event) =>
                setPaymentForm((prev) => ({
                  ...prev,
                  note: event.target.value
                }))
              }
              className="kb-input mt-2"
            />
          </div>
          <button
            type="submit"
            disabled={createPayment.isPending}
            className="kb-button w-full px-4 py-2 text-sm disabled:opacity-60"
          >
            {createPayment.isPending ? "Saving..." : "Record payment"}
          </button>
        </form>
      </Modal>

      <Modal
        title="WhatsApp reminder"
        open={isReminderOpen}
        onClose={() => setIsReminderOpen(false)}
      >
        <div className="space-y-4 text-sm text-slate-700">
          <div>
            <div className="text-xs uppercase text-slate-400">Customer</div>
            <div className="mt-1 font-semibold">
              {selectedDebt?.customerName || "Customer"}
            </div>
          </div>
          <div>
            <div className="text-xs uppercase text-slate-400">Message preview</div>
            <textarea
              rows={5}
              value={reminderPreview}
              readOnly
              className="kb-textarea mt-2"
            />
          </div>
          <a
            href={reminderLink}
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
