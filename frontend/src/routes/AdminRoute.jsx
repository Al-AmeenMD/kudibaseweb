import { Navigate, Outlet } from "react-router-dom";
import { useAuthContext } from "./AuthProvider.jsx";
import LoadingState from "../components/LoadingState.jsx";

export default function AdminRoute() {
  const { token, user, isChecking } = useAuthContext();
  if (isChecking) {
    return <LoadingState label="Checking access..." />;
  }
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  if (user?.role !== "ADMIN") {
    return <Navigate to="/" replace />;
  }
  return <Outlet />;
}
