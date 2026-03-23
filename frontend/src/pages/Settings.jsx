import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useAuthContext } from "../routes/AuthProvider.jsx";
import { getCurrency, setCurrency } from "../lib/format.js";
import { applyTheme, getTheme, setTheme } from "../lib/theme.js";
import api from "../lib/api.js";

const currencyOptions = [
  { value: "NGN", label: "NGN - Nigerian Naira" },
  { value: "USD", label: "USD - US Dollar" },
  { value: "EUR", label: "EUR - Euro" },
  { value: "GBP", label: "GBP - British Pound" },
  { value: "GHS", label: "GHS - Ghanaian Cedi" },
  { value: "KES", label: "KES - Kenyan Shilling" },
  { value: "ZAR", label: "ZAR - South African Rand" }
];

const defaultReminderTemplate =
  "Hello {name}, your outstanding balance at {business} is {balance}. Please make payment to {bankName} {accountNumber} ({accountName}).";

const emptyBusinessProfile = {
  businessName: "",
  ownerName: "",
  phone: "",
  email: "",
  address: "",
  bankName: "",
  accountName: "",
  accountNumber: "",
  logoUrl: "",
  reminderMessage: defaultReminderTemplate
};

export default function Settings() {
  const navigate = useNavigate();
  const { user } = useAuthContext();
  const isAdmin = user?.role === "ADMIN";
  const [currency, setCurrencyState] = useState(getCurrency());
  const [themeMode, setThemeMode] = useState(getTheme());
  const [exporting, setExporting] = useState("");
  const [businessProfile, setBusinessProfile] = useState(emptyBusinessProfile);

  const businessQuery = useQuery({
    queryKey: ["business-profile"],
    queryFn: async () => {
      const response = await api.get("/api/business-profile");
      return response.data.profile;
    },
    enabled: isAdmin
  });

  useEffect(() => {
    if (businessQuery.data) {
      setBusinessProfile({
        businessName: businessQuery.data.businessName || "",
        ownerName: businessQuery.data.ownerName || "",
        phone: businessQuery.data.phone || "",
        email: businessQuery.data.email || "",
        address: businessQuery.data.address || "",
        bankName: businessQuery.data.bankName || "",
        accountName: businessQuery.data.accountName || "",
        accountNumber: businessQuery.data.accountNumber || "",
        logoUrl: businessQuery.data.logoUrl || "",
        reminderMessage: businessQuery.data.reminderMessage || defaultReminderTemplate
      });
    }
  }, [businessQuery.data]);

  const saveBusinessProfile = useMutation({
    mutationFn: async (payload) => {
      const response = await api.put("/api/business-profile", payload);
      return response.data.profile;
    },
    onSuccess: () => {
      toast.success("Business profile saved");
      businessQuery.refetch();
    },
    onError: (error) => {
      const message =
        error?.response?.data?.message || "Unable to save business profile.";
      toast.error(message);
    }
  });

  const saveCurrency = (event) => {
    event.preventDefault();
    setCurrency(currency);
    toast.success("Currency preference saved");
  };

  const saveTheme = (event) => {
    event.preventDefault();
    setTheme(themeMode);
    applyTheme(themeMode);
    toast.success("Theme preference saved");
  };

  const submitBusinessProfile = (event) => {
    event.preventDefault();
    if (!businessProfile.businessName.trim()) {
      toast.error("Business name is required.");
      return;
    }
    const payload = {
      businessName: businessProfile.businessName.trim(),
      ownerName: businessProfile.ownerName.trim() || undefined,
      phone: businessProfile.phone.trim() || undefined,
      email: businessProfile.email.trim() || undefined,
      address: businessProfile.address.trim() || undefined,
      bankName: businessProfile.bankName.trim() || undefined,
      accountName: businessProfile.accountName.trim() || undefined,
      accountNumber: businessProfile.accountNumber.trim() || undefined,
      logoUrl: businessProfile.logoUrl || undefined,
      reminderMessage: businessProfile.reminderMessage.trim() || undefined
    };
    saveBusinessProfile.mutate(payload);
  };

  const handleLogoUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setBusinessProfile((prev) => ({
        ...prev,
        logoUrl: reader.result
      }));
    };
    reader.readAsDataURL(file);
  };

  const buildCsv = (headers, rows) => {
    const escapeCsv = (value) => {
      const text = String(value ?? "");
      return `"${text.replace(/"/g, '""')}"`;
    };
    const lines = [headers, ...rows].map((row) => row.map(escapeCsv).join(","));
    return lines.join("\n");
  };

  const exportCsvFile = (content, filename) => {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExport = async (type) => {
    try {
      setExporting(type);
      if (type === "sales") {
        const response = await api.get("/api/sales");
        const items = response.data.items || [];
        const rows = items.map((sale) => [
          sale.receipt?.receiptNumber || "",
          sale.customerName || "Walk-in",
          sale.customerPhone || "",
          sale.paymentMethod,
          sale.totalAmount,
          sale.createdAt
        ]);
        exportCsvFile(buildCsv(
          ["Receipt", "Customer", "Phone", "Payment", "Total", "Date"],
          rows
        ), "kudibase-sales.csv");
      }
      if (type === "debts") {
        const response = await api.get("/api/debts");
        const items = response.data.items || [];
        const rows = items.map((debt) => [
          debt.customerName,
          debt.phone || "",
          debt.amountTotal,
          debt.amountPaid,
          debt.balance,
          debt.status,
          debt.dueDate || ""
        ]);
        exportCsvFile(buildCsv(
          ["Customer", "Phone", "Total", "Paid", "Balance", "Status", "Due date"],
          rows
        ), "kudibase-debts.csv");
      }
      if (type === "inventory") {
        const response = await api.get("/api/products");
        const items = response.data.items || [];
        const rows = items.map((product) => [
          product.name,
          product.sku,
          product.price,
          product.quantityInStock,
          product.lowStockThreshold
        ]);
        exportCsvFile(buildCsv(
          ["Name", "SKU", "Price", "Stock", "Low stock threshold"],
          rows
        ), "kudibase-inventory.csv");
      }
      toast.success("Export completed");
    } catch (error) {
      toast.error("Export failed");
    } finally {
      setExporting("");
    }
  };

  const handleClearLocalData = () => {
    const ok = window.confirm(
      "Clear local data and sign out? This removes cached settings on this device."
    );
    if (!ok) return;
    localStorage.clear();
    navigate("/login");
    window.location.reload();
  };

  const handleDeactivateAccount = async () => {
    const ok = window.confirm(
      "Deactivate your account? You will be signed out and need an admin to reactivate you."
    );
    if (!ok) return;
    try {
      await api.patch("/api/auth/deactivate");
      localStorage.clear();
      navigate("/login");
      window.location.reload();
    } catch (error) {
      toast.error("Unable to deactivate account.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="kb-title">Settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage your profile and preferences.
        </p>
      </div>

      {isAdmin ? (
        <section className="kb-surface p-6 shadow-sm">
          <h2 className="text-lg font-semibold">Business profile</h2>
          <p className="mt-1 text-sm text-slate-600">
            Details shown on receipts and reminders.
          </p>
          <form onSubmit={submitBusinessProfile} className="mt-4 space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="kb-label">Business name</label>
                <input
                  type="text"
                  value={businessProfile.businessName}
                  onChange={(event) =>
                    setBusinessProfile((prev) => ({
                      ...prev,
                      businessName: event.target.value
                    }))
                  }
                  className="kb-input mt-2"
                  required
                />
              </div>
              <div>
                <label className="kb-label">Owner name</label>
                <input
                  type="text"
                  value={businessProfile.ownerName}
                  onChange={(event) =>
                    setBusinessProfile((prev) => ({
                      ...prev,
                      ownerName: event.target.value
                    }))
                  }
                  className="kb-input mt-2"
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="kb-label">Phone</label>
                <input
                  type="text"
                  value={businessProfile.phone}
                  onChange={(event) =>
                    setBusinessProfile((prev) => ({
                      ...prev,
                      phone: event.target.value
                    }))
                  }
                  className="kb-input mt-2"
                />
              </div>
              <div>
                <label className="kb-label">Email</label>
                <input
                  type="email"
                  value={businessProfile.email}
                  onChange={(event) =>
                    setBusinessProfile((prev) => ({
                      ...prev,
                      email: event.target.value
                    }))
                  }
                  className="kb-input mt-2"
                />
              </div>
            </div>

            <div>
              <label className="kb-label">Address</label>
              <input
                type="text"
                value={businessProfile.address}
                onChange={(event) =>
                  setBusinessProfile((prev) => ({
                    ...prev,
                    address: event.target.value
                  }))
                }
                className="kb-input mt-2"
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="kb-label">Bank name</label>
                <input
                  type="text"
                  value={businessProfile.bankName}
                  onChange={(event) =>
                    setBusinessProfile((prev) => ({
                      ...prev,
                      bankName: event.target.value
                    }))
                  }
                  className="kb-input mt-2"
                />
              </div>
              <div>
                <label className="kb-label">Account name</label>
                <input
                  type="text"
                  value={businessProfile.accountName}
                  onChange={(event) =>
                    setBusinessProfile((prev) => ({
                      ...prev,
                      accountName: event.target.value
                    }))
                  }
                  className="kb-input mt-2"
                />
              </div>
            </div>

            <div>
              <label className="kb-label">Account number</label>
              <input
                type="text"
                value={businessProfile.accountNumber}
                onChange={(event) =>
                  setBusinessProfile((prev) => ({
                    ...prev,
                    accountNumber: event.target.value
                  }))
                }
                className="kb-input mt-2"
              />
            </div>

            <div>
              <label className="kb-label">Logo file</label>
              <input
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className="kb-input mt-2"
              />
            </div>

            <div>
              <label className="kb-label">Reminder message</label>
              <textarea
                rows={4}
                value={businessProfile.reminderMessage}
                onChange={(event) =>
                  setBusinessProfile((prev) => ({
                    ...prev,
                    reminderMessage: event.target.value
                  }))
                }
                className="kb-textarea mt-2"
              />
              <div className="mt-2 text-xs text-slate-500">
                Use placeholders: {"{name}"}, {"{balance}"}, {"{business}"}, {"{bankName}"}, {"{accountNumber}"}, {"{accountName}"}.
              </div>
            </div>

            {businessProfile.logoUrl ? (
              <div className="flex items-center gap-3">
                <img
                  src={businessProfile.logoUrl}
                  alt="Business logo preview"
                  className="h-12 w-12 rounded-xl object-cover"
                />
                <button
                  type="button"
                  onClick={() =>
                    setBusinessProfile((prev) => ({ ...prev, logoUrl: "" }))
                  }
                  className="kb-button-outline px-3 py-2 text-xs"
                >
                  Remove logo
                </button>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={saveBusinessProfile.isPending}
              className="kb-button px-4 py-2 text-sm"
            >
              {saveBusinessProfile.isPending ? "Saving..." : "Save business profile"}
            </button>
          </form>
        </section>
      ) : null}

      <section className="kb-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Currency preference</h2>
        <form onSubmit={saveCurrency} className="mt-4 space-y-4">
          <div>
            <label className="kb-label">Default currency</label>
            <select
              value={currency}
              onChange={(event) => setCurrencyState(event.target.value)}
              className="kb-select mt-2"
            >
              {currencyOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="kb-button-outline px-4 py-2 text-sm">
            Save currency
          </button>
        </form>
      </section>

      <section className="kb-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Theme</h2>
        <form onSubmit={saveTheme} className="mt-4 space-y-4">
          <div>
            <label className="kb-label">Theme mode</label>
            <select
              value={themeMode}
              onChange={(event) => setThemeMode(event.target.value)}
              className="kb-select mt-2"
            >
              <option value="system">System default</option>
              <option value="light">Light mode</option>
              <option value="dark">Dark mode</option>
            </select>
          </div>
          <button type="submit" className="kb-button-outline px-4 py-2 text-sm">
            Save theme
          </button>
        </form>
      </section>

      <section className="kb-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Backup & export</h2>
        <p className="mt-1 text-sm text-slate-600">
          Download your data as CSV for safe keeping.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => handleExport("sales")}
            disabled={exporting === "sales"}
            className="kb-button-outline px-4 py-2 text-sm"
          >
            {exporting === "sales" ? "Exporting..." : "Export sales CSV"}
          </button>
          <button
            type="button"
            onClick={() => handleExport("debts")}
            disabled={exporting === "debts"}
            className="kb-button-outline px-4 py-2 text-sm"
          >
            {exporting === "debts" ? "Exporting..." : "Export debts CSV"}
          </button>
          <button
            type="button"
            onClick={() => handleExport("inventory")}
            disabled={exporting === "inventory"}
            className="kb-button-outline px-4 py-2 text-sm"
          >
            {exporting === "inventory" ? "Exporting..." : "Export inventory CSV"}
          </button>
        </div>
      </section>

      <section className="kb-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-rose-600">Danger zone</h2>
        <p className="mt-1 text-sm text-slate-600">
          These actions affect your access on this device.
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={handleClearLocalData}
            className="kb-button-outline px-4 py-2 text-sm"
          >
            Clear local data
          </button>
          <button
            type="button"
            onClick={handleDeactivateAccount}
            className="kb-button px-4 py-2 text-sm"
          >
            Deactivate my account
          </button>
        </div>
      </section>
    </div>
  );
}
