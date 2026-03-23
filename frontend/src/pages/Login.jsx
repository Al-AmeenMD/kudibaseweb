import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { useAuthContext } from "../routes/AuthProvider.jsx";
import LoadingState from "../components/LoadingState.jsx";
import api from "../lib/api.js";

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuthContext();
  const [form, setForm] = useState({ email: "", password: "" });

  const { data: setupData } = useQuery({
    queryKey: ["setup-status"],
    queryFn: async () => {
      const res = await api.get("/api/auth/setup-status");
      return res.data;
    }
  });

  const mutation = useMutation({
    mutationFn: login,
    onSuccess: () => {
      toast.success("Welcome back");
      navigate("/");
    },
    onError: (error) => {
      const message =
        error?.response?.data?.message || "Unable to sign in. Try again.";
      toast.error(message);
    }
  });

  const onSubmit = (event) => {
    event.preventDefault();
    if (!form.email.includes("@") || form.password.length < 6) {
      toast.error("Enter a valid email and password.");
      return;
    }
    mutation.mutate(form);
  };

  if (mutation.isPending) {
    return <LoadingState label="Signing you in..." />;
  }

  return (
    <div className="min-h-[calc(100vh-5rem)]">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-10 sm:px-6">
        <div className="kb-hero p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <img
              src="/kudibase_logo.png"
              alt="KudiBase"
              className="h-12 w-12 rounded-2xl object-cover"
            />
            <div>
              <div className="text-lg font-semibold text-slate-900">KudiBase</div>
              <div className="text-sm text-slate-600">Your offline shop assistant</div>
            </div>
          </div>
        </div>

        <form onSubmit={onSubmit} className="kb-surface p-6 shadow-sm">
          <h1 className="kb-title">Sign in</h1>
          <p className="mt-2 text-sm text-slate-600">
            Access your KudiBase workspace and keep sales moving.
          </p>

          <div className="mt-6 space-y-4">
            <div>
              <label className="kb-label">Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, email: event.target.value }))
                }
                className="kb-input mt-2"
              />
            </div>
            <div>
              <label className="kb-label">Password</label>
              <input
                type="password"
                required
                value={form.password}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, password: event.target.value }))
                }
                className="kb-input mt-2"
              />
            </div>
          </div>

          <div className="mt-2 text-right">
            <Link className="text-sm font-semibold text-slate-900" to="/forgot-password">
              Forgot password?
            </Link>
          </div>

          <button
            type="submit"
            disabled={mutation.isPending}
            className="kb-button mt-6 w-full px-4 py-2 text-sm disabled:opacity-60"
          >
            Sign in
          </button>

          {setupData?.needsSetup && (
            <div className="mt-4 text-sm text-slate-600">
              First time?{" "}
              <Link className="font-semibold text-slate-900" to="/register">
                Set up your account
              </Link>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
