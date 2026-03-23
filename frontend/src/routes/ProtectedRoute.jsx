import { Navigate, Outlet } from "react-router-dom";
import { useAuthContext } from "./AuthProvider.jsx";
import LoadingState from "../components/LoadingState.jsx";

export default function ProtectedRoute() {
  const { token, isChecking } = useAuthContext();
  if (isChecking) {
    return <LoadingState label="Checking session..." />;
  }
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}
