import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { useAuthContext } from "../routes/AuthProvider.jsx";
import LoadingState from "../components/LoadingState.jsx";
import api from "../lib/api.js";

export default function Register() {
  const navigate = useNavigate();
  const { register } = useAuthContext();
  const [form, setForm] = useState({ name: "", email: "", password: "" });

  const { data: setupData, isLoading: checkingSetup } = useQuery({
    queryKey: ["setup-status"],
    queryFn: async () => {
      const res = await api.get("/api/auth/setup-status");
      return res.data;
    }
  });

  useEffect(() => {
    if (setupData && !setupData.needsSetup) {
      toast.error("Registration is closed. Contact your admin.");
      navigate("/login", { replace: true });
    }
  }, [setupData, navigate]);

  const mutation = useMutation({
    mutationFn: register,
    onSuccess: () => {
      toast.success("Account created");
      navigate("/");
    },
    onError: (error) => {
      const message =
        error?.response?.data?.message || "Unable to create account.";
      toast.error(message);
    }
  });

  if (checkingSetup) {
    return <LoadingState label="Checking..." />;
  }

  const onSubmit = (event) => {
    event.preventDefault();
    if (
      form.name.trim().length < 2 ||
      !form.email.includes("@") ||
      form.password.length < 6
    ) {
      toast.error("Enter a valid name, email, and password.");
      return;
    }
    mutation.mutate(form);
  };

  if (mutation.isPending) {
    return <LoadingState label="Creating account..." />;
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
          <h1 className="kb-title">Create account</h1>
          <p className="mt-2 text-sm text-slate-600">
            Start tracking sales, inventory, and debts with KudiBase.
          </p>

          <div className="mt-6 space-y-4">
            <div>
              <label className="kb-label">Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, name: event.target.value }))
                }
                className="kb-input mt-2"
              />
            </div>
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

          <button
            type="submit"
            disabled={mutation.isPending}
            className="kb-button mt-6 w-full px-4 py-2 text-sm disabled:opacity-60"
          >
            Create account
          </button>

          <div className="mt-4 text-sm text-slate-600">
            Already have an account?{" "}
            <Link className="font-semibold text-slate-900" to="/login">
              Sign in
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
