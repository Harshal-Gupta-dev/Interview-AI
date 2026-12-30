import { createContext, useEffect, useState } from "react";
import { getme } from "./service/auth.api";

// eslint-disable-next-line react-refresh/only-export-components
export const authContext = createContext(null);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    // Fetch session once at app root instead of inside every component calling useauth()
    useEffect(() => {
        const controller = new AbortController();
        let active = true;

        (async () => {
            try {
                const data = await getme(controller.signal);
                if (active) {
                    setUser(data?.user || null);
                }
            } catch {
                if (active && !controller.signal.aborted) {
                    setUser(null);
                }
            } finally {
                if (active && !controller.signal.aborted) {
                    setLoading(false);
                }
            }
        })();

        return () => {
            active = false;
            controller.abort();
        };
    }, []);

    return (
        <authContext.Provider value={{ user, setUser, loading, setLoading }}>
            {children}
        </authContext.Provider>
    );
};
