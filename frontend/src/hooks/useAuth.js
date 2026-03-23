import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase.js";
import api from "../lib/api.js";

const USER_KEY = "kudibase_user";

export function useAuth() {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      setLoading(false);
    });

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, s) => {
        setSession(s);
        if (!s) {
          localStorage.removeItem(USER_KEY);
          setUser(null);
        }
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  const login = useCallback(async (payload) => {
    const response = await api.post("/api/auth/login", payload);
    const { session: serverSession, user: userData } = response.data;

    // Set the session from the server response
    await supabase.auth.setSession({
      access_token: serverSession.access_token,
      refresh_token: serverSession.refresh_token
    });

    localStorage.setItem(USER_KEY, JSON.stringify(userData));
    setUser(userData);
    return response.data;
  }, []);

  const register = useCallback(async (payload) => {
    const response = await api.post("/api/auth/register", payload);
    const { session: serverSession, user: userData } = response.data;

    await supabase.auth.setSession({
      access_token: serverSession.access_token,
      refresh_token: serverSession.refresh_token
    });

    localStorage.setItem(USER_KEY, JSON.stringify(userData));
    setUser(userData);
    return response.data;
  }, []);

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    localStorage.removeItem(USER_KEY);
    setSession(null);
    setUser(null);
  }, []);

  const updateUser = useCallback(
    (nextUser) => {
      if (!session) return;
      localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
      setUser(nextUser);
    },
    [session]
  );

  const forgotPassword = useCallback(async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`
    });
    if (error) throw error;
  }, []);

  const resetPassword = useCallback(async (newPassword) => {
    const { error } = await supabase.auth.updateUser({
      password: newPassword
    });
    if (error) throw error;
  }, []);

  const token = session?.access_token || null;

  const value = useMemo(
    () => ({
      token,
      session,
      user,
      loading,
      login,
      register,
      logout,
      updateUser,
      forgotPassword,
      resetPassword
    }),
    [token, session, user, loading, login, register, logout, updateUser, forgotPassword, resetPassword]
  );

  return value;
}
