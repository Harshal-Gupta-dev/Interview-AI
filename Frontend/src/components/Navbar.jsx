import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useAuth } from "../Features/auth/Hooks/useAuth";

export default function Navbar({ rightSlot = null }) {
    const { user, handleLogout } = useAuth();
    const navigate = useNavigate();
    const [loggingOut, setLoggingOut] = useState(false);

    const onLogout = async () => {
        setLoggingOut(true);
        await handleLogout();
        navigate("/login", { replace: true });
    };

    const initial = user?.username?.[0]?.toUpperCase() || "U";

    return (
        <header className="sticky top-0 z-40 w-full bg-[#070b14]/80 backdrop-blur-xl border-b border-slate-800/70">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
                <Link to="/" className="flex items-center gap-2.5 group shrink-0">
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-teal-400 flex items-center justify-center shadow-lg shadow-indigo-500/20">
                        <svg className="w-4 h-4 text-slate-950" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 2L2 7l10 5 10-5-10-5z" />
                            <path d="M2 17l10 5 10-5" />
                            <path d="M2 12l10 5 10-5" />
                        </svg>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                        <span className="text-sm font-bold tracking-tight text-slate-100 group-hover:text-white transition-colors">
                            Interview<span className="text-indigo-400">.AI</span>
                        </span>
                        <span className="hidden sm:inline-block text-[10px] font-mono uppercase tracking-wider text-teal-300/90 bg-teal-400/10 border border-teal-400/20 px-1.5 py-0.5 rounded">
                            Pro
                        </span>
                    </div>
                </Link>

                <div className="flex items-center gap-2.5 sm:gap-3">
                    {rightSlot}
                    {user && (
                        <>
                            <div className="hidden sm:flex items-center gap-2 pl-2 pr-3 py-1 rounded-full bg-slate-900/90 border border-slate-800">
                                {user.avatar ? (
                                    <img
                                        src={user.avatar}
                                        alt={user.username}
                                        referrerPolicy="no-referrer"
                                        className="w-6 h-6 rounded-full object-cover border border-indigo-400/30"
                                    />
                                ) : (
                                    <span className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 flex items-center justify-center text-[11px] font-bold">
                                        {initial}
                                    </span>
                                )}
                                <span className="text-xs font-medium text-slate-300 max-w-[120px] truncate">
                                    {user.username}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={onLogout}
                                disabled={loggingOut}
                                className="text-xs font-medium text-slate-300 hover:text-white bg-slate-900/80 hover:bg-slate-800 border border-slate-700/80 px-3 py-1.5 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                            >
                                {loggingOut ? "Signing out…" : "Log out"}
                            </button>
                        </>
                    )}
                </div>
            </div>
        </header>
    );
}
