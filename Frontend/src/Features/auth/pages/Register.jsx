import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import GoogleSignInButton from "../../../components/GoogleSignInButton";
import { useAuth } from "../Hooks/useAuth";

function Register() {
    const navigate = useNavigate();
    const { user, loading, handleRegister, handleGoogleLogin } = useAuth();

    const [username, setUsername] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    if (!loading && user) {
        return <Navigate to="/" replace />;
    }

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        if (password.length < 6) {
            setError("Password must be at least 6 characters.");
            return;
        }

        setSubmitting(true);
        const result = await handleRegister({
            username: username.trim(),
            email: email.trim(),
            password,
        });
        setSubmitting(false);

        if (result.ok) {
            navigate("/", { replace: true });
        } else {
            setError(result.message || "Could not create account. Please try again.");
        }
    };

    const onGoogleCredential = async (credential) => {
        setError("");
        setSubmitting(true);
        const result = await handleGoogleLogin({ credential });
        setSubmitting(false);

        if (result.ok) {
            navigate("/", { replace: true });
        } else {
            setError(result.message || "Google sign-up failed. Please try again.");
        }
    };

    if (loading) {
        return (
            <main className="app-backdrop min-h-screen flex items-center justify-center">
                <div className="w-9 h-9 rounded-full border-2 border-slate-700 border-t-indigo-400 animate-spin" />
            </main>
        );
    }

    return (
        <div className="app-backdrop min-h-screen flex items-center justify-center px-4 py-10">
            <div className="w-full max-w-md animate-fade-in">
                {/* Brand Mark */}
                <div className="flex items-center justify-center gap-2.5 mb-7">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-teal-400 flex items-center justify-center shadow-lg shadow-indigo-500/25">
                        <svg className="w-5 h-5 text-slate-950" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 2L2 7l10 5 10-5-10-5z" />
                            <path d="M2 17l10 5 10-5" />
                            <path d="M2 12l10 5 10-5" />
                        </svg>
                    </div>
                    <span className="text-lg font-bold tracking-tight text-slate-100">
                        Interview<span className="text-indigo-400">.AI</span>
                    </span>
                </div>

                {/* Card */}
                <div className="rounded-2xl bg-[#0d1322]/90 backdrop-blur-xl border border-slate-800/80 p-7 sm:p-8 shadow-2xl shadow-black/40">
                    <div className="text-center mb-6">
                        <h1 className="text-2xl font-bold tracking-tight text-white">
                            Create your account
                        </h1>
                        <p className="mt-1.5 text-sm text-slate-400">
                            Start generating tailored interview strategies
                        </p>
                    </div>

                    {error && (
                        <div
                            role="alert"
                            className="mb-5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-300 flex items-start gap-2"
                        >
                            <span className="mt-0.5 shrink-0">!</span>
                            <span>{error}</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label htmlFor="register-username" className="block text-xs font-semibold text-slate-300 tracking-wide mb-1.5">
                                Username
                            </label>
                            <input
                                id="register-username"
                                type="text"
                                required
                                autoComplete="username"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                className="block w-full rounded-xl bg-[#0a101d] border border-slate-800 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all"
                                placeholder="harshal_dev"
                            />
                        </div>

                        <div>
                            <label htmlFor="register-email" className="block text-xs font-semibold text-slate-300 tracking-wide mb-1.5">
                                Email address
                            </label>
                            <input
                                id="register-email"
                                type="email"
                                required
                                autoComplete="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="block w-full rounded-xl bg-[#0a101d] border border-slate-800 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all"
                                placeholder="you@example.com"
                            />
                        </div>

                        <div>
                            <label htmlFor="register-password" className="block text-xs font-semibold text-slate-300 tracking-wide mb-1.5">
                                Password
                            </label>
                            <div className="relative">
                                <input
                                    id="register-password"
                                    type={showPassword ? "text" : "password"}
                                    required
                                    minLength={6}
                                    autoComplete="new-password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="block w-full rounded-xl bg-[#0a101d] border border-slate-800 px-3.5 py-2.5 pr-16 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all"
                                    placeholder="Min. 6 characters"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((v) => !v)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-slate-400 hover:text-indigo-300 transition-colors cursor-pointer"
                                >
                                    {showPassword ? "Hide" : "Show"}
                                </button>
                            </div>
                        </div>

                        <label className="flex items-start gap-2.5 text-xs text-slate-400 pt-1 select-none cursor-pointer">
                            <input
                                type="checkbox"
                                required
                                className="mt-0.5 h-4 w-4 rounded border-slate-700 bg-[#0a101d] accent-indigo-500"
                            />
                            <span className="leading-relaxed">
                                I agree to the Terms of Service and Privacy Policy.
                            </span>
                        </label>

                        <button
                            type="submit"
                            disabled={submitting}
                            className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:bg-indigo-500/50 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 active:scale-[0.99] transition-all cursor-pointer disabled:cursor-not-allowed"
                        >
                            {submitting && (
                                <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                            )}
                            <span>{submitting ? "Creating account…" : "Create account"}</span>
                        </button>
                    </form>

                    <div className="relative flex items-center my-5">
                        <div className="flex-grow border-t border-slate-800/80" />
                        <span className="px-3 text-[10px] font-mono uppercase tracking-widest text-slate-500">
                            or continue with
                        </span>
                        <div className="flex-grow border-t border-slate-800/80" />
                    </div>

                    <GoogleSignInButton
                        onCredential={onGoogleCredential}
                        onError={(msg) => setError(msg)}
                        disabled={submitting}
                        text="signup_with"
                    />

                    <p className="text-center text-xs text-slate-400 pt-5 mt-5 border-t border-slate-800/70">
                        Already have an account?{" "}
                        <Link
                            to="/login"
                            className="font-semibold text-indigo-400 hover:text-indigo-300 transition-colors"
                        >
                            Sign in
                        </Link>
                    </p>
                </div>
            </div>
        </div>
    );
}

export default Register;
