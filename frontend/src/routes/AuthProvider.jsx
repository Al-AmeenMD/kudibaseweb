import { createContext, useContext, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../hooks/useAuth.js";
import api from "../lib/api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const auth = useAuth();
  const { token, updateUser, logout, loading } = auth;

  const sessionQuery = useQuery({
    queryKey: ["auth", "me"],
    queryFn: async () => {
      const response = await api.get("/api/auth/me");
      return response.data.user;
    },
    enabled: Boolean(token) && !loading,
    retry: 1
  });

  useEffect(() => {
    if (!token) return;
    if (sessionQuery.data) {
      updateUser(sessionQuery.data);
    }
  }, [token, sessionQuery.data, updateUser]);

  useEffect(() => {
    if (!token) return;
    if (sessionQuery.isError) {
      logout();
    }
  }, [token, sessionQuery.isError, logout]);

  const value = {
    ...auth,
    isChecking: loading || (Boolean(token) && (sessionQuery.isLoading || sessionQuery.isFetching))
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthContext() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("AuthProvider is missing");
  }
  return ctx;
}
