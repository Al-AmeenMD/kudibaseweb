import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import api from "../lib/api.js";
import { formatMoney } from "../lib/format.js";
import { getSales, upsertSales } from "../lib/offlineDb.js";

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

export default function Admin() {
  const [form, setForm] = useState({ email: "", newPassword: "" });
  const [selectedUser, setSelectedUser] = useState(null);
  const [createForm, setCreateForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "STAFF"
  });
  const [businessProfile, setBusinessProfile] = useState(emptyBusinessProfile);

  const usersQuery = useQuery({
    queryKey: ["admin", "users"],
    queryFn: async () => {
      try {
        const response = await api.get("/api/auth/admin/users");
        localStorage.setItem("kb_admin_users", JSON.stringify(response.data));
        return response.data;
      } catch (error) {
        const cached = localStorage.getItem("kb_admin_users");
        return cached ? JSON.parse(cached) : { users: [], count: 0 };
      }
    }
  });

  const salesQuery = useQuery({
    queryKey: ["admin", "sales"],
    queryFn: async () => {
      try {
        const response = await api.get("/api/sales");
        await upsertSales(response.data.items || []);
        return response.data.items || [];
      } catch (error) {
        return getSales();
      }
    }
  });

  const businessQuery = useQuery({
    queryKey: ["business-profile"],
    queryFn: async () => {
      const response = await api.get("/api/business-profile");
      return response.data.profile;
    }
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

  const resetMutation = useMutation({
    mutationFn: async (payload) => {
      const response = await api.post("/api/auth/admin-reset-password", payload);
      return response.data;
    },
    onSuccess: () => {
      toast.success("Password reset successful");
      setForm({ email: "", newPassword: "" });
    },
    onError: (error) => {
      const message =
        error?.response?.data?.message || "Unable to reset password.";
      toast.error(message);
    }
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, payload }) => {
      const response = await api.patch(`/api/auth/admin/users/${id}`, payload);
      return response.data.user;
    },
    onSuccess: () => {
      toast.success("User updated");
      usersQuery.refetch();
    },
    onError: (error) => {
      const message =
        error?.response?.data?.message || "Unable to update user.";
      toast.error(message);
    }
  });

  const createUserMutation = useMutation({
    mutationFn: async (payload) => {
      const response = await api.post("/api/auth/admin/users", payload);
      return response.data.user;
    },
    onSuccess: () => {
      toast.success("User created");
      usersQuery.refetch();
      setCreateForm({ name: "", email: "", password: "", role: "STAFF" });
    },
    onError: (error) => {
      const message =
        error?.response?.data?.message || "Unable to create user.";
      toast.error(message);
    }
  });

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

  const onSubmit = (event) => {
    event.preventDefault();
    if (!form.email.includes("@") || form.newPassword.length < 6) {
      toast.error("Enter a valid email and a strong password.");
      return;
    }
    resetMutation.mutate({
      email: form.email.trim(),
      newPassword: form.newPassword
    });
  };

  const users = usersQuery.data?.users || [];
  const userCount = usersQuery.data?.count || 0;
  const sales = salesQuery.data || [];
  const filteredUsers = useMemo(() => {
    if (!form.email.trim()) return users;
    const term = form.email.trim().toLowerCase();
    return users.filter((user) =>
      [user.name, user.email, user.role].some((value) =>
        String(value).toLowerCase().includes(term)
      )
    );
  }, [users, form.email]);

  const salesByStaff = useMemo(() => {
    const map = new Map();
    sales.forEach((sale) => {
      const userId = sale.user?.id || "unknown";
      const current = map.get(userId) || {
        id: userId,
        name: sale.user?.name || "Unknown",
        email: sale.user?.email || "",
        role: sale.user?.role || "",
        totalSales: 0,
        saleCount: 0
      };
      const amount = Number(sale.totalAmount || 0);
      current.totalSales += amount;
      current.saleCount += 1;
      map.set(userId, current);
    });
    return Array.from(map.values()).sort((a, b) => b.totalSales - a.totalSales);
  }, [sales]);

  const selectedSales = useMemo(() => {
    if (!selectedUser) return [];
    return sales.filter((sale) => sale.user?.id === selectedUser.id);
  }, [sales, selectedUser]);

  return (
    <div className="space-y-6">
      <div className="kb-hero p-6 shadow-sm">
        <h1 className="kb-title">Admin console</h1>
        <p className="mt-2 text-sm text-slate-600">
          Manage sensitive actions for your workspace.
        </p>
      </div>

      <section className="grid gap-4 md:grid-cols-3">
        <div className="kb-surface p-5 shadow-sm">
          <div className="text-xs uppercase text-slate-400">Registered users</div>
          <div className="mt-2 text-2xl font-semibold">{userCount}</div>
        </div>
        <div className="kb-surface p-5 shadow-sm">
          <div className="text-xs uppercase text-slate-400">Admins</div>
          <div className="mt-2 text-2xl font-semibold">
            {users.filter((user) => user.role === "ADMIN").length}
          </div>
        </div>
        <div className="kb-surface p-5 shadow-sm">
          <div className="text-xs uppercase text-slate-400">Staff</div>
          <div className="mt-2 text-2xl font-semibold">
            {users.filter((user) => user.role === "STAFF").length}
          </div>
        </div>
      </section>

      <section className="kb-surface p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Sales by staff</h2>
            <p className="mt-1 text-sm text-slate-600">
              Overview of sales performance per staff member.
            </p>
          </div>
          <div className="text-sm text-slate-500">
            {sales.length} sales total
          </div>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="kb-table-head text-left text-xs uppercase tracking-wide">
              <tr>
                <th className="px-6 py-3">Staff</th>
                <th className="px-6 py-3">Email</th>
                <th className="px-6 py-3">Sales</th>
                <th className="px-6 py-3">Transactions</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {salesQuery.isLoading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                    Loading sales...
                  </td>
                </tr>
              ) : salesByStaff.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                    No sales yet.
                  </td>
                </tr>
              ) : (
                salesByStaff.map((staff) => (
                  <tr key={staff.id} className="hover:bg-emerald-50/40">
                    <td className="px-6 py-4 font-medium text-slate-900">
                      {staff.name}
                    </td>
                    <td className="px-6 py-4 text-slate-500">{staff.email}</td>
                    <td className="px-6 py-4 text-slate-900">
                      {formatMoney(staff.totalSales)}
                    </td>
                    <td className="px-6 py-4 text-slate-500">{staff.saleCount}</td>
                    <td className="px-6 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedUser(staff)}
                        className="kb-button-outline px-3 py-1 text-xs"
                      >
                        View details
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="kb-surface p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Staff sales details</h2>
            <p className="mt-1 text-sm text-slate-600">
              {selectedUser
                ? `Showing sales for ${selectedUser.name}.`
                : "Select a staff member to view their sales."}
            </p>
          </div>
          {selectedUser ? (
            <button
              type="button"
              onClick={() => setSelectedUser(null)}
              className="kb-button-outline px-3 py-1 text-xs"
            >
              Clear selection
            </button>
          ) : null}
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="kb-table-head text-left text-xs uppercase tracking-wide">
              <tr>
                <th className="px-6 py-3">Receipt</th>
                <th className="px-6 py-3">Customer</th>
                <th className="px-6 py-3">Payment</th>
                <th className="px-6 py-3">Total</th>
                <th className="px-6 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!selectedUser ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                    Select a staff member to see their sales.
                  </td>
                </tr>
              ) : selectedSales.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                    No sales for this staff yet.
                  </td>
                </tr>
              ) : (
                selectedSales.map((sale) => (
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
                    <td className="px-6 py-4 text-slate-900">
                      {formatMoney(sale.totalAmount)}
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      {new Date(sale.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="kb-surface p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Team members</h2>
            <p className="mt-1 text-sm text-slate-600">
              Click a user to prefill the reset form.
            </p>
          </div>
          <input
            type="text"
            value={form.email}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, email: event.target.value }))
            }
            placeholder="Search by name or email"
            className="kb-input max-w-xs"
          />
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="kb-table-head text-left text-xs uppercase tracking-wide">
              <tr>
                <th className="px-6 py-3">Name</th>
                <th className="px-6 py-3">Email</th>
                <th className="px-6 py-3">Role</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Created</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {usersQuery.isLoading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                    Loading users...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                    No users found.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => (
                  <tr key={user.id} className="hover:bg-emerald-50/40">
                    <td className="px-6 py-4 font-medium text-slate-900">
                      {user.name}
                    </td>
                    <td className="px-6 py-4 text-slate-500">{user.email}</td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-3 py-1 text-xs ${
                          user.role === "ADMIN" ? "kb-badge-green" : "kb-badge-amber"
                        }`}
                      >
                        {user.role}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-3 py-1 text-xs ${
                          user.isActive ? "kb-badge-green" : "kb-badge-amber"
                        }`}
                      >
                        {user.isActive ? "Active" : "Disabled"}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      {new Date(user.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="inline-flex flex-wrap gap-2 justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedUser(user);
                            setForm((prev) => ({ ...prev, email: user.email }));
                          }}
                          className="kb-button-outline px-3 py-1 text-xs"
                        >
                          Select
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateMutation.mutate({
                              id: user.id,
                              payload: { role: user.role === "ADMIN" ? "STAFF" : "ADMIN" }
                            })
                          }
                          className="kb-button-outline px-3 py-1 text-xs"
                          disabled={updateMutation.isPending}
                        >
                          {user.role === "ADMIN" ? "Make staff" : "Make admin"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateMutation.mutate({
                              id: user.id,
                              payload: { isActive: !user.isActive }
                            })
                          }
                          className="kb-button-outline px-3 py-1 text-xs"
                          disabled={updateMutation.isPending}
                        >
                          {user.isActive ? "Disable" : "Enable"}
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

      <section className="kb-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Business profile</h2>
        <p className="mt-1 text-sm text-slate-600">
          Details shown on receipts and reminders.
        </p>
        <form
          onSubmit={(event) => {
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
          }}
          className="mt-6 space-y-4"
        >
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
              onChange={(event) => {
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
              }}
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

      <section className="kb-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Create staff account</h2>
        <p className="mt-1 text-sm text-slate-600">
          Add a new staff member and assign their role.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!createForm.name.trim() || !createForm.email.includes("@") || createForm.password.length < 6) {
              toast.error("Enter a valid name, email, and password.");
              return;
            }
            createUserMutation.mutate({
              name: createForm.name.trim(),
              email: createForm.email.trim(),
              password: createForm.password,
              role: createForm.role
            });
          }}
          className="mt-6 grid gap-4 md:grid-cols-2"
        >
          <div>
            <label className="kb-label">Full name</label>
            <input
              type="text"
              value={createForm.name}
              onChange={(event) =>
                setCreateForm((prev) => ({ ...prev, name: event.target.value }))
              }
              className="kb-input mt-2"
              required
            />
          </div>
          <div>
            <label className="kb-label">Email</label>
            <input
              type="email"
              value={createForm.email}
              onChange={(event) =>
                setCreateForm((prev) => ({ ...prev, email: event.target.value }))
              }
              className="kb-input mt-2"
              required
            />
          </div>
          <div>
            <label className="kb-label">Temporary password</label>
            <input
              type="password"
              value={createForm.password}
              onChange={(event) =>
                setCreateForm((prev) => ({ ...prev, password: event.target.value }))
              }
              className="kb-input mt-2"
              required
            />
          </div>
          <div>
            <label className="kb-label">Role</label>
            <select
              value={createForm.role}
              onChange={(event) =>
                setCreateForm((prev) => ({ ...prev, role: event.target.value }))
              }
              className="kb-select mt-2"
            >
              <option value="STAFF">Staff</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={createUserMutation.isPending}
              className="kb-button w-full px-4 py-2 text-sm disabled:opacity-60 sm:w-auto"
            >
              {createUserMutation.isPending ? "Creating..." : "Create user"}
            </button>
          </div>
        </form>
      </section>

      <section className="kb-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Reset user password</h2>
        <p className="mt-1 text-sm text-slate-600">
          {selectedUser
            ? `Reset password for ${selectedUser.name}.`
            : "Use this if a team member loses access to their account."}
        </p>
        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label className="kb-label">User email</label>
            <input
              type="email"
              value={form.email}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, email: event.target.value }))
              }
              className="kb-input mt-2"
              required
            />
          </div>
          <div>
            <label className="kb-label">New password</label>
            <input
              type="password"
              value={form.newPassword}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, newPassword: event.target.value }))
              }
              className="kb-input mt-2"
              required
            />
          </div>
          <button
            type="submit"
            disabled={resetMutation.isPending}
            className="kb-button w-full px-4 py-2 text-sm disabled:opacity-60 sm:w-auto"
          >
            {resetMutation.isPending ? "Resetting..." : "Reset password"}
          </button>
        </form>
      </section>
    </div>
  );
}
