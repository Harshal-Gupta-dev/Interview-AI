/* eslint-disable react-refresh/only-export-components */
import { Suspense, lazy } from "react";
import { createBrowserRouter, Navigate } from "react-router";
import Protected from "./Features/auth/components/Protected.jsx";

// Route-level code splitting keeps the initial JS bundle small
const Login = lazy(() => import("./Features/auth/pages/Login.jsx"));
const Register = lazy(() => import("./Features/auth/pages/Register.jsx"));
const Home = lazy(() => import("./Features/interview AI/pages/Home.jsx"));
const Interview = lazy(() => import("./Features/interview AI/pages/Interview.jsx"));
const MockInterview = lazy(() => import("./Features/mock interview/pages/MockInterview.jsx"));

function PageLoader() {
    return (
        <main className="app-backdrop min-h-screen w-full flex flex-col items-center justify-center gap-3 text-slate-300">
            <div className="w-9 h-9 rounded-full border-2 border-slate-700 border-t-indigo-400 animate-spin" />
            <span className="text-xs font-mono uppercase tracking-widest text-slate-400">
                Loading Workspace…
            </span>
        </main>
    );
}

const withSuspense = (element) => (
    <Suspense fallback={<PageLoader />}>{element}</Suspense>
);

export const router = createBrowserRouter([
    {
        path: "/login",
        element: withSuspense(<Login />),
    },
    {
        path: "/register",
        element: withSuspense(<Register />),
    },
    {
        path: "/",
        element: <Protected>{withSuspense(<Home />)}</Protected>,
    },
    {
        path: "/interview/:interview",
        element: <Protected>{withSuspense(<Interview />)}</Protected>,
    },
    {
        path: "/interview/:interview/mock",
        element: <Protected>{withSuspense(<MockInterview />)}</Protected>,
    },
    {
        path: "*",
        element: <Navigate to="/" replace />,
    },
]);
