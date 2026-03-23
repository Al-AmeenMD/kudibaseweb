import { useEffect, useMemo, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuthContext } from "../routes/AuthProvider.jsx";
import Icon from "../components/Icon.jsx";
import api from "../lib/api.js";
import { useOnlineStatus } from "../hooks/useOnlineStatus.js";
import { getLastSync, processSyncQueue } from "../lib/sync.js";
import {
  setBusinessProfile,
  upsertDebts,
  upsertProducts,
  upsertSales
} from "../lib/offlineDb.js";

const navItems = [
  { path: "/", label: "Dashboard", icon: "house.fill" },
  { path: "/sales", label: "Sales", icon: "cart.fill" },
  { path: "/records", label: "Records", icon: "doc.plaintext" },
  { path: "/inventory", label: "Inventory", icon: "cube.box" },
  { path: "/debts", label: "Debts", icon: "exclamationmark.circle" },
  { path: "/receipts", label: "Receipts", icon: "receipt" },
  { path: "/settings", label: "Settings", icon: "gearshape" }
];

export default function AppLayout() {
  const { user, logout } = useAuthContext();
  const isOnline = useOnlineStatus();
  const [lastSync, setLastSync] = useState(getLastSync());
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("kb_sidebar") === "collapsed";
  });
  const adminProfileQuery = useQuery({
    queryKey: ["business-profile", "admin"],
    queryFn: async () => {
      const response = await api.get("/api/business-profile");
      return response.data.profile;
    },
    enabled: user?.role === "ADMIN"
  });

  const publicProfileQuery = useQuery({
    queryKey: ["business-profile", "public"],
    queryFn: async () => {
      const response = await api.get("/api/business-profile/public");
      return response.data.profile;
    },
    enabled: user?.role !== "ADMIN"
  });

  const displayName = user?.name || "User";

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(
      "kb_sidebar",
      sidebarCollapsed ? "collapsed" : "expanded"
    );
  }, [sidebarCollapsed]);

  useEffect(() => {
    if (!isOnline) return;
    processSyncQueue().then(() => {
      setLastSync(getLastSync());
    });
  }, [isOnline]);

  useEffect(() => {
    if (!isOnline || !user) return;
    let cancelled = false;
    const loadCaches = async () => {
      try {
        const profileUrl = user.role === "ADMIN"
          ? "/api/business-profile"
          : "/api/business-profile/public";
        const [profileRes, productsRes, debtsRes, salesRes] = await Promise.all([
          api.get(profileUrl),
          api.get("/api/products"),
          api.get("/api/debts"),
          api.get("/api/sales")
        ]);
        if (cancelled) return;
        await setBusinessProfile(profileRes.data.profile);
        await upsertProducts(productsRes.data.items || []);
        await upsertDebts(debtsRes.data.items || []);
        await upsertSales(salesRes.data.items || []);
      } catch {
        // ignore cache prefetch errors
      }
    };
    loadCaches();
    return () => {
      cancelled = true;
    };
  }, [isOnline, user]);

  const sidebarWidth = useMemo(
    () => (sidebarCollapsed ? "w-20" : "w-64"),
    [sidebarCollapsed]
  );

  const visibleNavItems = user?.role === "ADMIN"
    ? [...navItems, { path: "/admin", label: "Admin", icon: "shield.fill" }]
    : navItems;

  return (
    <div className="min-h-screen text-slate-900">
      <div className="flex min-h-screen">
        <aside
          className={`hidden ${sidebarWidth} sticky top-0 h-screen flex-col border-r border-slate-200 bg-white px-4 py-6 transition-all duration-200 md:flex`}
        >
          <div
            className={`flex items-center ${
              sidebarCollapsed ? "justify-center" : "justify-between"
            }`}
          >
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex items-center gap-3"
              aria-label="Refresh"
            >
              <img
                src="/kudibase_logo.png"
                alt="KudiBase"
                className="h-9 w-9 rounded-xl object-cover"
              />
              {!sidebarCollapsed ? (
                <div className="text-xl font-semibold text-slate-900">
                  KudiBase
                </div>
              ) : null}
            </button>
            {!sidebarCollapsed ? (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-emerald-50"
                aria-label="Collapse sidebar"
              >
                <Icon name="chevron.left" size={18} />
              </button>
            ) : null}
          </div>
          {sidebarCollapsed ? (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              className="mt-4 rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-emerald-50"
              aria-label="Expand sidebar"
            >
              <Icon name="chevron.right" size={18} />
            </button>
          ) : null}
          <nav className="mt-8 flex flex-1 flex-col gap-2 overflow-hidden">
            {visibleNavItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === "/"}
                className={({ isActive }) =>
                  `rounded-xl px-3 py-2 text-sm transition ${
                    isActive
                      ? "bg-emerald-700 text-white"
                      : "text-slate-600 hover:bg-emerald-50"
                  }`
                }
              >
                <span
                  className={`inline-flex items-center gap-2 ${
                    sidebarCollapsed ? "justify-center" : ""
                  }`}
                >
                  <Icon name={item.icon} size={18} />
                  {!sidebarCollapsed ? item.label : null}
                </span>
              </NavLink>
            ))}
          </nav>
          <button
            type="button"
            onClick={logout}
            className={`mt-6 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-emerald-50 ${
              sidebarCollapsed ? "px-2" : ""
            }`}
          >
            {sidebarCollapsed ? <Icon name="person.circle" size={18} /> : "Sign out"}
          </button>
        </aside>

        <div className="flex min-h-screen flex-1 flex-col">
          <header className="flex flex-col items-start gap-3 border-b border-slate-200 bg-white px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <div className="text-sm text-slate-500">Welcome</div>
              <div className="text-lg font-semibold text-slate-900">
                {displayName}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span
                className={`rounded-full px-3 py-1 ${
                  isOnline ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                }`}
              >
                {isOnline ? "Online" : "Offline"}
              </span>
              {lastSync ? (
                <span className="text-slate-400">
                  Last sync {new Date(lastSync).toLocaleString()}
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={logout}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-emerald-50 md:hidden"
            >
              Sign out
            </button>
          </header>

          <main className="flex-1 px-4 py-6 pb-28 sm:px-6 sm:py-8 md:pb-8">
            <Outlet />
          </main>
        </div>
      </div>

      <nav className="fixed inset-x-0 bottom-0 flex items-center justify-around border-t border-slate-200 bg-white px-3 py-2 pb-[env(safe-area-inset-bottom)] md:hidden">
            {visibleNavItems.map((item) => (
              <NavLink
            key={item.path}
            to={item.path}
            end={item.path === "/"}
            className={({ isActive }) =>
              `rounded-full px-3 py-2 text-[11px] font-medium ${
                isActive ? "bg-emerald-700 text-white" : "text-slate-600"
              }`
            }
          >
            <span className="inline-flex flex-col items-center gap-1">
              <Icon name={item.icon} size={16} />
              <span className="leading-none">{item.label}</span>
            </span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
