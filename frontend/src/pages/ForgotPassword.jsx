import { useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { useAuthContext } from "../routes/AuthProvider.jsx";
import LoadingState from "../components/LoadingState.jsx";

export default function ForgotPassword() {
    const { forgotPassword } = useAuthContext();
    const [email, setEmail] = useState("");
    const [loading, setLoading] = useState(false);
    const [sent, setSent] = useState(false);

    const onSubmit = async (event) => {
        event.preventDefault();
        if (!email.includes("@")) {
            toast.error("Enter a valid email address.");
            return;
        }

        setLoading(true);
        try {
            await forgotPassword(email);
            setSent(true);
            toast.success("Password reset email sent!");
        } catch (error) {
            toast.error(error?.message || "Failed to send reset email.");
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return <LoadingState label="Sending reset email..." />;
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

                <div className="kb-surface p-6 shadow-sm">
                    {sent ? (
                        <>
                            <h1 className="kb-title">Check your email</h1>
                            <p className="mt-2 text-sm text-slate-600">
                                We&apos;ve sent a password reset link to <strong>{email}</strong>.
                                Click the link in the email to set a new password.
                            </p>
                            <div className="mt-6 text-sm text-slate-600">
                                <Link className="font-semibold text-slate-900" to="/login">
                                    Back to sign in
                                </Link>
                            </div>
                        </>
                    ) : (
                        <form onSubmit={onSubmit}>
                            <h1 className="kb-title">Forgot password</h1>
                            <p className="mt-2 text-sm text-slate-600">
                                Enter your email and we&apos;ll send you a link to reset your password.
                            </p>

                            <div className="mt-6">
                                <label className="kb-label">Email</label>
                                <input
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(event) => setEmail(event.target.value)}
                                    className="kb-input mt-2"
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={loading}
                                className="kb-button mt-6 w-full px-4 py-2 text-sm disabled:opacity-60"
                            >
                                Send reset link
                            </button>

                            <div className="mt-4 text-sm text-slate-600">
                                Remember your password?{" "}
                                <Link className="font-semibold text-slate-900" to="/login">
                                    Sign in
                                </Link>
                            </div>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
}
