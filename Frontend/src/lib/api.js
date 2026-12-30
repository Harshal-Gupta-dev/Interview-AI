import axios from "axios";

const DEFAULT_API_URL = "https://interview-ai-xb7p.onrender.com";

export const API_BASE_URL = (import.meta.env.VITE_API_URL || DEFAULT_API_URL).replace(/\/+$/, "");

export const apiClient = axios.create({
    baseURL: API_BASE_URL,
    withCredentials: true,
    timeout: 20000,
});

export function getApiErrorMessage(err, fallback = "Something went wrong. Please try again.") {
    if (axios.isCancel(err)) return null;
    return (
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        (err?.code === "ECONNABORTED" ? "Request timed out. Please try again." : null) ||
        err?.message ||
        fallback
    );
}
