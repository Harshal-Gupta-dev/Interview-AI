import { Navigate } from "react-router";
import { useAuth } from "../Hooks/useAuth";

const Protected = ({ children }) => {
    const { loading, user } = useAuth();

    if (loading) {
        return (
            <main className="app-backdrop h-screen w-screen text-slate-100 flex flex-col items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-10 h-10 border-2 border-slate-700 border-t-indigo-400 rounded-full animate-spin" />
                    <p className="text-xs font-semibold tracking-widest text-slate-400 uppercase font-mono">
                        Verifying Session…
                    </p>
                </div>
            </main>
        );
    }

    if (!user) {
        return <Navigate to="/login" replace />;
    }

    return children;
};

export default Protected;
