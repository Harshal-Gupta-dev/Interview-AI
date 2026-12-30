import { useEffect, useRef, useState } from "react";

const GOOGLE_SCRIPT_SRC = "https://accounts.google.com/gsi/client";
let googleScriptPromise = null;

function loadGoogleScript() {
    if (typeof window === "undefined") return Promise.reject(new Error("Window unavailable"));
    if (window.google?.accounts?.id) return Promise.resolve();
    if (googleScriptPromise) return googleScriptPromise;

    googleScriptPromise = new Promise((resolve, reject) => {
        const existing = document.querySelector(`script[src="${GOOGLE_SCRIPT_SRC}"]`);
        if (existing) {
            existing.addEventListener("load", () => resolve(), { once: true });
            existing.addEventListener("error", () => reject(new Error("Failed to load Google Sign-In script")), { once: true });
            return;
        }
        const script = document.createElement("script");
        script.src = GOOGLE_SCRIPT_SRC;
        script.async = true;
        script.defer = true;
        script.onload = () => resolve();
        script.onerror = () => {
            googleScriptPromise = null;
            reject(new Error("Failed to load Google Sign-In script"));
        };
        document.head.appendChild(script);
    });

    return googleScriptPromise;
}

export default function GoogleSignInButton({ onCredential, onError, disabled = false, text = "continue_with" }) {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    const containerRef = useRef(null);
    const onCredentialRef = useRef(onCredential);
    const onErrorRef = useRef(onError);
    const [loadFailed, setLoadFailed] = useState(false);

    useEffect(() => {
        onCredentialRef.current = onCredential;
        onErrorRef.current = onError;
    }, [onCredential, onError]);

    useEffect(() => {
        if (!clientId) return undefined;
        let cancelled = false;

        loadGoogleScript()
            .then(() => {
                if (cancelled || !containerRef.current || !window.google?.accounts?.id) return;

                window.google.accounts.id.initialize({
                    client_id: clientId,
                    callback: (response) => {
                        if (response?.credential) {
                            onCredentialRef.current?.(response.credential);
                        } else {
                            onErrorRef.current?.("Google did not return a credential token.");
                        }
                    },
                });

                containerRef.current.innerHTML = "";
                const width = Math.min(360, Math.max(220, containerRef.current.offsetWidth || 320));
                window.google.accounts.id.renderButton(containerRef.current, {
                    theme: "filled_black",
                    size: "large",
                    shape: "rectangular",
                    text,
                    width,
                    logo_alignment: "left",
                });
            })
            .catch(() => {
                if (!cancelled) setLoadFailed(true);
            });

        return () => {
            cancelled = true;
        };
    }, [clientId, text]);

    if (!clientId) {
        return (
            <div className="rounded-xl border border-dashed border-slate-700/80 bg-[#0a101d]/70 px-3.5 py-2.5 text-center text-[11px] text-slate-400">
                Google Sign-In unavailable (set <code className="font-mono text-indigo-300">VITE_GOOGLE_CLIENT_ID</code>)
            </div>
        );
    }

    if (loadFailed) {
        return (
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-center text-[11px] text-amber-300">
                Could not load Google Sign-In. Check your connection or ad blocker.
            </div>
        );
    }

    return (
        <div
            className={`w-full flex justify-center transition-opacity ${disabled ? "opacity-50 pointer-events-none" : ""}`}
        >
            <div ref={containerRef} className="w-full flex justify-center min-h-[42px]" />
        </div>
    );
}
