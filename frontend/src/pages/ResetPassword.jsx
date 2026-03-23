import { useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useAuthContext } from "../routes/AuthProvider.jsx";
import LoadingState from "../components/LoadingState.jsx";

export default function ResetPassword() {
    const navigate = useNavigate();
    const { resetPassword } = useAuthContext();
    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [loading, setLoading] = useState(false);

    const onSubmit = async (event) => {
        event.preventDefault();

        if (password.length < 6) {
            toast.error("Password must be at least 6 characters.");
            return;
        }
        if (password !== confirm) {
            toast.error("Passwords do not match.");
            return;
        }

        setLoading(true);
        try {
            await resetPassword(password);
            toast.success("Password updated successfully!");
            navigate("/");
        } catch (error) {
            toast.error(error?.message || "Failed to update password.");
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return <LoadingState label="Updating password..." />;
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
                    <h1 className="kb-title">Set new password</h1>
                    <p className="mt-2 text-sm text-slate-600">
                        Enter your new password below.
                    </p>

                    <div className="mt-6 space-y-4">
                        <div>
                            <label className="kb-label">New password</label>
                            <input
                                type="password"
                                required
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                className="kb-input mt-2"
                            />
                        </div>
                        <div>
                            <label className="kb-label">Confirm password</label>
                            <input
                                type="password"
                                required
                                value={confirm}
                                onChange={(event) => setConfirm(event.target.value)}
                                className="kb-input mt-2"
                            />
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="kb-button mt-6 w-full px-4 py-2 text-sm disabled:opacity-60"
                    >
                        Update password
                    </button>
                </form>
            </div>
        </div>
    );
}
