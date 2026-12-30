import { useContext } from "react";
import { authContext } from "../auth.context";
import { login, register, logout, googleLogin } from "../service/auth.api";
import { getApiErrorMessage } from "../../../lib/api";

export const useAuth = () => {
    const context = useContext(authContext);
    if (!context) {
        throw new Error("useAuth must be used inside an AuthProvider");
    }

    const { user, setUser, loading, setLoading } = context;

    const handleLogin = async ({ email, password }) => {
        try {
            const data = await login({ email, password });
            if (data?.user) {
                setUser(data.user);
                return { ok: true };
            }
            return { ok: false, message: "Invalid response from server." };
        } catch (err) {
            return {
                ok: false,
                message: getApiErrorMessage(err, "Invalid email or password."),
            };
        }
    };

    const handleRegister = async ({ username, email, password }) => {
        try {
            const data = await register({ username, email, password });
            if (data?.user) {
                setUser(data.user);
                return { ok: true };
            }
            return { ok: false, message: "Invalid response from server." };
        } catch (err) {
            return {
                ok: false,
                message: getApiErrorMessage(err, "Could not create account."),
            };
        }
    };

    const handleGoogleLogin = async ({ credential }) => {
        try {
            const data = await googleLogin({ credential });
            if (data?.user) {
                setUser(data.user);
                return { ok: true };
            }
            return { ok: false, message: "Invalid response from server." };
        } catch (err) {
            return {
                ok: false,
                message: getApiErrorMessage(err, "Google sign-in failed."),
            };
        }
    };

    const handleLogout = async () => {
        try {
            await logout();
        } catch {
            // Still clear client state even if session was already expired
        } finally {
            setUser(null);
            setLoading(false);
        }
    };

    return { user, loading, handleLogin, handleRegister, handleGoogleLogin, handleLogout };
};
