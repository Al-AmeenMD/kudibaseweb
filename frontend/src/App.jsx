import { Route, Routes } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { useEffect } from "react";
import AppLayout from "./layout/AppLayout.jsx";
import ProtectedRoute from "./routes/ProtectedRoute.jsx";
import AdminRoute from "./routes/AdminRoute.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import ForgotPassword from "./pages/ForgotPassword.jsx";
import ResetPassword from "./pages/ResetPassword.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import SalesPOS from "./pages/SalesPOS.jsx";
import Records from "./pages/Records.jsx";
import Inventory from "./pages/Inventory.jsx";
import Debts from "./pages/Debts.jsx";
import Receipts from "./pages/Receipts.jsx";
import ReceiptDetail from "./pages/ReceiptDetail.jsx";
import DebtDetail from "./pages/DebtDetail.jsx";
import Settings from "./pages/Settings.jsx";
import Admin from "./pages/Admin.jsx";
import Privacy from "./pages/Privacy.jsx";
import Help from "./pages/Help.jsx";
import { applyTheme, getTheme } from "./lib/theme.js";

export default function App() {
  useEffect(() => {
    applyTheme(getTheme());
  }, []);

  return (
    <div className="min-h-screen">
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/sales" element={<SalesPOS />} />
            <Route path="/records" element={<Records />} />
            <Route path="/inventory" element={<Inventory />} />
            <Route path="/debts" element={<Debts />} />
            <Route path="/debts/:id" element={<DebtDetail />} />
            <Route path="/receipts" element={<Receipts />} />
            <Route path="/receipts/:id" element={<ReceiptDetail />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/help" element={<Help />} />
          </Route>
        </Route>
        <Route element={<AdminRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/admin" element={<Admin />} />
          </Route>
        </Route>
      </Routes>
      <Toaster position="top-right" />
    </div>
  );
}
