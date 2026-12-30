import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import Navbar from "../../../components/Navbar";
import { useInterview } from "../hooks/useinterview";

function getScoreMeta(score) {
    if (score >= 80) return { color: "#10b981", textClass: "text-emerald-400", label: "Strong match for this role" };
    if (score >= 60) return { color: "#f59e0b", textClass: "text-amber-400", label: "Good foundation, targeted prep recommended" };
    return { color: "#f43f5e", textClass: "text-rose-400", label: "Significant skill gaps to address" };
}

function getSeverityStyle(severity) {
    switch (severity?.toLowerCase()) {
        case "high":
        case "hard":
        case "critical":
            return "bg-rose-500/10 text-rose-300 border-rose-500/25";
        case "medium":
        case "moderate":
            return "bg-amber-500/10 text-amber-300 border-amber-500/25";
        case "low":
        case "minor":
            return "bg-emerald-500/10 text-emerald-300 border-emerald-500/25";
        default:
            return "bg-slate-500/10 text-slate-300 border-slate-500/25";
    }
}

function ReportSkeleton() {
    return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-3 space-y-3">
                <div className="skeleton h-10 w-full rounded-xl" />
                <div className="skeleton h-10 w-full rounded-xl" />
                <div className="skeleton h-10 w-full rounded-xl" />
            </div>
            <div className="lg:col-span-6 space-y-4">
                <div className="skeleton h-7 w-2/3 rounded-lg" />
                <div className="skeleton h-28 w-full rounded-xl" />
                <div className="skeleton h-20 w-full rounded-xl" />
                <div className="skeleton h-20 w-full rounded-xl" />
            </div>
            <div className="lg:col-span-3 space-y-4">
                <div className="skeleton h-44 w-full rounded-xl" />
                <div className="skeleton h-16 w-full rounded-xl" />
                <div className="skeleton h-16 w-full rounded-xl" />
            </div>
        </div>
    );
}

export default function Interview() {
    const params = useParams();
    const targetId = params.interview;
    return <InterviewView key={targetId} targetId={targetId} />;
}

function InterviewView({ targetId }) {
    const { report, loading, getReportbyId, getResumePdf } = useInterview();

    const [activeTab, setActiveTab] = useState("technical");
    const [expandedSet, setExpandedSet] = useState(() => new Set([0]));
    const [checkedTasks, setCheckedTasks] = useState(() => new Set());
    const [severityFilter, setSeverityFilter] = useState("all");
    const [copiedKey, setCopiedKey] = useState(null);
    const [pdfLoading, setPdfLoading] = useState(false);
    const [toastError, setToastError] = useState("");
    const [loadError, setLoadError] = useState("");

    useEffect(() => {
        if (!targetId) return undefined;
        const controller = new AbortController();

        (async () => {
            const res = await getReportbyId(targetId, { signal: controller.signal });
            if (!res.ok && !res.cancelled) {
                setLoadError(res.message || "Failed to load report.");
            }
        })();

        return () => controller.abort();
    }, [targetId, getReportbyId]);

    const handlePdfDownload = async () => {
        if (!targetId || pdfLoading) return;
        setToastError("");
        setPdfLoading(true);
        const res = await getResumePdf(targetId);
        setPdfLoading(false);
        if (!res.ok) {
            setToastError(res.message || "Could not generate resume PDF.");
        }
    };

    const toggleExpand = (idx) => {
        setExpandedSet((prev) => {
            const next = new Set(prev);
            if (next.has(idx)) next.delete(idx);
            else next.add(idx);
            return next;
        });
    };

    const toggleTask = (key) => {
        setCheckedTasks((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };

    const handleCopy = async (key, text) => {
        try {
            await navigator.clipboard.writeText(text || "");
            setCopiedKey(key);
            setTimeout(() => setCopiedKey(null), 1600);
        } catch {
            // Clipboard unavailable in insecure contexts
        }
    };

    const activeQuestions = useMemo(() => {
        if (activeTab === "technical") return report?.technicalQuestion || [];
        if (activeTab === "behavioral") return report?.behavioralQuestion || [];
        return [];
    }, [activeTab, report]);

    const filteredGaps = useMemo(() => {
        const gaps = report?.skillGaps || [];
        if (severityFilter === "all") return gaps;
        return gaps.filter((g) => {
            const s = g.severity?.toLowerCase() || "";
            if (severityFilter === "high") return ["high", "hard", "critical"].includes(s);
            if (severityFilter === "medium") return ["medium", "moderate"].includes(s);
            if (severityFilter === "low") return ["low", "minor"].includes(s);
            return true;
        });
    }, [report, severityFilter]);

    const totalTasks = useMemo(() => {
        return (report?.preparationPlan || []).reduce((sum, day) => sum + (day.tasks?.length || 0), 0);
    }, [report]);

    const radius = 40;
    const circumference = 2 * Math.PI * radius;
    const currentScore = Number(report?.matchScore) || 0;
    const strokeDashoffset = circumference - (currentScore / 100) * circumference;
    const scoreMeta = getScoreMeta(currentScore);

    const tabs = [
        { id: "technical", label: "Technical Drill", count: report?.technicalQuestion?.length || 0 },
        { id: "behavioral", label: "Behavioral Drill", count: report?.behavioralQuestion?.length || 0 },
        { id: "roadmap", label: "Prep Roadmap", count: report?.preparationPlan?.length || 0 },
    ];

    const expandAll = () => setExpandedSet(new Set(activeQuestions.map((_, i) => i)));
    const collapseAll = () => setExpandedSet(new Set());

    return (
        <div className="app-backdrop min-h-screen flex flex-col text-slate-100">
            <Navbar
                rightSlot={
                    <Link
                        to="/"
                        className="text-xs font-medium text-slate-300 hover:text-white bg-slate-900/80 hover:bg-slate-800 border border-slate-700/80 px-3 py-1.5 rounded-lg transition-colors"
                    >
                        ← Back
                    </Link>
                }
            />

            {/* PDF overlay */}
            {pdfLoading && (
                <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-md z-50 flex flex-col items-center justify-center gap-4 p-4">
                    <div className="w-12 h-12 rounded-full border-3 border-slate-700 border-t-indigo-400 border-r-teal-400 animate-spin" />
                    <div className="text-center space-y-1">
                        <p className="text-white font-semibold text-sm sm:text-base">
                            Compiling ATS-Ready PDF Resume…
                        </p>
                        <p className="text-slate-400 text-xs font-mono">
                            Formatting layout with headless renderer
                        </p>
                    </div>
                </div>
            )}

            {toastError && (
                <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4">
                    <div
                        role="alert"
                        className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-300 flex items-center justify-between gap-3"
                    >
                        <span>{toastError}</span>
                        <button
                            type="button"
                            onClick={() => setToastError("")}
                            className="hover:text-white cursor-pointer"
                            aria-label="Dismiss"
                        >
                            ✕
                        </button>
                    </div>
                </div>
            )}

            {loadError ? (
                <main className="flex-1 flex items-center justify-center px-4 py-16">
                    <div className="max-w-md w-full rounded-2xl bg-[#0d1322] border border-slate-800 p-8 text-center space-y-4">
                        <h1 className="text-lg font-bold text-white">Couldn&apos;t load this report</h1>
                        <p className="text-xs text-slate-400">{loadError}</p>
                        <div className="flex items-center justify-center gap-3 pt-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setLoadError("");
                                    getReportbyId(targetId, { force: true }).then((res) => {
                                        if (!res.ok) setLoadError(res.message || "Failed to load report.");
                                    });
                                }}
                                className="rounded-lg bg-indigo-500 hover:bg-indigo-400 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                            >
                                Retry
                            </button>
                            <Link
                                to="/"
                                className="rounded-lg bg-slate-800 hover:bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-200"
                            >
                                Back to plans
                            </Link>
                        </div>
                    </div>
                </main>
            ) : loading || !report ? (
                <ReportSkeleton />
            ) : (
                <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 animate-fade-in">
                    {/* Report Title Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-6 border-b border-slate-800/70">
                        <div className="min-w-0">
                            <span className="text-[11px] font-mono uppercase tracking-wider text-teal-300">
                                Interview Blueprint
                            </span>
                            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white mt-0.5 truncate">
                                {report.title || "Custom Interview Report"}
                            </h1>
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            <Link
                                to={`/interview/${targetId}/mock`}
                                className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 border border-teal-400/35 px-4 py-2.5 text-xs font-semibold text-teal-200 transition-all"
                            >
                                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                                </svg>
                                <span>Start Mock Interview</span>
                            </Link>
                            <button
                                type="button"
                                onClick={handlePdfDownload}
                                disabled={pdfLoading}
                                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-indigo-400 hover:from-indigo-400 hover:to-teal-400 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-500/20 transition-all cursor-pointer disabled:opacity-60"
                            >
                                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                                    <polyline points="14 2 14 8 20 8" />
                                    <path d="M12 18v-6" />
                                    <path d="M9.5 15.5 12 18l2.5-2.5" />
                                </svg>
                                <span>Download Resume PDF</span>
                            </button>
                        </div>
                    </div>

                    {/* 3-Column Dashboard */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                        {/* Left Rail: Navigation */}
                        <aside className="lg:col-span-3 lg:sticky lg:top-20 space-y-4">
                            <nav className="rounded-2xl bg-[#0d1322]/90 border border-slate-800/80 p-2.5 flex flex-row lg:flex-col gap-1.5 overflow-x-auto custom-scroll">
                                {tabs.map((tab) => {
                                    const active = activeTab === tab.id;
                                    return (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            onClick={() => {
                                                setActiveTab(tab.id);
                                                setExpandedSet(new Set([0]));
                                            }}
                                            className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                                                active
                                                    ? "bg-indigo-500/15 text-indigo-300 border border-indigo-400/30"
                                                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent"
                                            }`}
                                        >
                                            <span>{tab.label}</span>
                                            <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md ${active ? "bg-indigo-500/20 text-indigo-200" : "bg-slate-800 text-slate-400"}`}>
                                                {tab.count}
                                            </span>
                                        </button>
                                    );
                                })}
                            </nav>

                            {activeTab === "roadmap" && totalTasks > 0 && (
                                <div className="rounded-2xl bg-[#0d1322]/90 border border-slate-800/80 p-4 space-y-2">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="font-semibold text-slate-300">Session Progress</span>
                                        <span className="font-mono text-teal-300">
                                            {checkedTasks.size}/{totalTasks}
                                        </span>
                                    </div>
                                    <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                                        <div
                                            className="h-full bg-gradient-to-r from-indigo-500 to-teal-400 transition-all duration-300"
                                            style={{ width: `${Math.round((checkedTasks.size / totalTasks) * 100)}%` }}
                                        />
                                    </div>
                                </div>
                            )}
                        </aside>

                        {/* Center: Active Tab Content */}
                        <section className="lg:col-span-6 space-y-4">
                            <div className="flex items-center justify-between gap-3">
                                <div>
                                    <h2 className="text-lg font-bold text-white">
                                        {activeTab === "technical" && "Technical Questions"}
                                        {activeTab === "behavioral" && "Behavioral Questions"}
                                        {activeTab === "roadmap" && "Preparation Roadmap"}
                                    </h2>
                                    <p className="text-xs text-slate-400">
                                        {activeTab === "technical" && "Targeted engineering questions with interviewer intent and model answers."}
                                        {activeTab === "behavioral" && "Cross-functional scenarios tailored to this role."}
                                        {activeTab === "roadmap" && "Check off tasks as you work through your sprint plan."}
                                    </p>
                                </div>

                                {(activeTab === "technical" || activeTab === "behavioral") && activeQuestions.length > 0 && (
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                            type="button"
                                            onClick={expandAll}
                                            className="text-[11px] font-medium text-slate-400 hover:text-indigo-300 px-2 py-1 rounded hover:bg-slate-800/60 transition-colors cursor-pointer"
                                        >
                                            Expand all
                                        </button>
                                        <button
                                            type="button"
                                            onClick={collapseAll}
                                            className="text-[11px] font-medium text-slate-400 hover:text-slate-200 px-2 py-1 rounded hover:bg-slate-800/60 transition-colors cursor-pointer"
                                        >
                                            Collapse
                                        </button>
                                    </div>
                                )}
                            </div>

                            {/* Questions List */}
                            {(activeTab === "technical" || activeTab === "behavioral") && (
                                <div className="space-y-3">
                                    {activeQuestions.length === 0 ? (
                                        <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-xs text-slate-500">
                                            No questions in this section.
                                        </div>
                                    ) : (
                                        activeQuestions.map((q, idx) => {
                                            const isOpen = expandedSet.has(idx);
                                            const badge = activeTab === "technical" ? `Q${idx + 1}` : `B${idx + 1}`;
                                            const copyId = `${activeTab}-${idx}`;
                                            return (
                                                <div
                                                    key={copyId}
                                                    className="rounded-xl bg-[#0d1322]/90 border border-slate-800/80 overflow-hidden transition-colors hover:border-slate-700"
                                                >
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleExpand(idx)}
                                                        className="w-full text-left p-4 flex items-start justify-between gap-3 cursor-pointer"
                                                    >
                                                        <div className="flex items-start gap-3">
                                                            <span className="font-mono text-[11px] font-bold text-indigo-300 bg-indigo-500/15 border border-indigo-400/20 px-2 py-0.5 rounded shrink-0 mt-0.5">
                                                                {badge}
                                                            </span>
                                                            <span className="text-sm font-semibold text-slate-100 leading-relaxed">
                                                                {q.question}
                                                            </span>
                                                        </div>
                                                        <span className={`text-slate-400 text-xs mt-1 shrink-0 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}>
                                                            ▾
                                                        </span>
                                                    </button>

                                                    {isOpen && (
                                                        <div className="px-4 pb-4 pt-3 border-t border-slate-800/70 bg-[#0a101d]/60 space-y-4 text-xs animate-fade-in">
                                                            <div className="space-y-1">
                                                                <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-teal-300">
                                                                    Why They Ask
                                                                </div>
                                                                <p className="text-slate-300 leading-relaxed">
                                                                    {q.intention}
                                                                </p>
                                                            </div>
                                                            <div className="space-y-1.5">
                                                                <div className="flex items-center justify-between">
                                                                    <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-indigo-300">
                                                                        Winning Answer
                                                                    </span>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleCopy(copyId, q.answer)}
                                                                        className="text-[11px] font-medium text-slate-400 hover:text-indigo-300 transition-colors cursor-pointer"
                                                                    >
                                                                        {copiedKey === copyId ? "Copied ✓" : "Copy answer"}
                                                                    </button>
                                                                </div>
                                                                <p className="text-slate-200 leading-relaxed bg-[#0d1322] border border-slate-800/80 rounded-lg p-3.5 whitespace-pre-line">
                                                                    {q.answer}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            )}

                            {/* Roadmap List */}
                            {activeTab === "roadmap" && (
                                <div className="space-y-4">
                                    {(report.preparationPlan || []).length === 0 ? (
                                        <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-xs text-slate-500">
                                            No preparation plan available.
                                        </div>
                                    ) : (
                                        report.preparationPlan.map((dayPlan, dIdx) => (
                                            <div
                                                key={dIdx}
                                                className="rounded-xl bg-[#0d1322]/90 border border-slate-800/80 p-5 space-y-4"
                                            >
                                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800/70">
                                                    <div className="flex items-center gap-3">
                                                        <span className="font-mono text-[11px] font-bold uppercase bg-indigo-500/20 text-indigo-300 border border-indigo-400/25 px-2.5 py-1 rounded-lg">
                                                            {dayPlan.day}
                                                        </span>
                                                        <h3 className="text-sm font-bold text-slate-100">
                                                            {dayPlan.focus}
                                                        </h3>
                                                    </div>
                                                    <span className="font-mono text-[10px] text-slate-500 uppercase">
                                                        Module {String(dIdx + 1).padStart(2, "0")}
                                                    </span>
                                                </div>
                                                <ul className="space-y-2">
                                                    {(dayPlan.tasks || []).map((task, tIdx) => {
                                                        const key = `${dIdx}-${tIdx}`;
                                                        const done = checkedTasks.has(key);
                                                        return (
                                                            <li key={key}>
                                                                <label className="flex items-start gap-3 text-xs cursor-pointer group select-none">
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={done}
                                                                        onChange={() => toggleTask(key)}
                                                                        className="mt-0.5 h-4 w-4 rounded accent-teal-400 cursor-pointer"
                                                                    />
                                                                    <span className={`leading-relaxed transition-colors ${done ? "line-through text-slate-500" : "text-slate-300 group-hover:text-white"}`}>
                                                                        {task}
                                                                    </span>
                                                                </label>
                                                            </li>
                                                        );
                                                    })}
                                                </ul>
                                            </div>
                                        ))
                                    )}
                                </div>
                            )}
                        </section>

                        {/* Right Rail: Score & Skill Gaps */}
                        <aside className="lg:col-span-3 lg:sticky lg:top-20 space-y-5">
                            {/* Match Score Gauge */}
                            <div className="rounded-2xl bg-[#0d1322]/90 border border-slate-800/80 p-5 flex flex-col items-center text-center">
                                <div className="w-full text-left text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-3">
                                    Match Score
                                </div>
                                <div className="relative flex items-center justify-center mb-3">
                                    <svg className="w-28 h-28 -rotate-90" viewBox="0 0 100 100">
                                        <circle cx="50" cy="50" r={radius} stroke="#1e293b" strokeWidth="8" fill="transparent" />
                                        <circle
                                            cx="50"
                                            cy="50"
                                            r={radius}
                                            stroke={scoreMeta.color}
                                            strokeWidth="8"
                                            fill="transparent"
                                            strokeDasharray={circumference}
                                            strokeDashoffset={strokeDashoffset}
                                            strokeLinecap="round"
                                            className="transition-all duration-700"
                                        />
                                    </svg>
                                    <span className="absolute text-2xl font-extrabold font-mono text-white">
                                        {currentScore}%
                                    </span>
                                </div>
                                <p className={`text-xs font-semibold ${scoreMeta.textClass}`}>
                                    {scoreMeta.label}
                                </p>
                            </div>

                            {/* Skill Gaps with Severity Filter */}
                            <div className="rounded-2xl bg-[#0d1322]/90 border border-slate-800/80 p-4 space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                        Skill Gaps
                                    </span>
                                    <span className="text-[11px] font-mono text-slate-500">
                                        {filteredGaps.length}
                                    </span>
                                </div>

                                <div className="flex flex-wrap gap-1.5">
                                    {["all", "high", "medium", "low"].map((lvl) => (
                                        <button
                                            key={lvl}
                                            type="button"
                                            onClick={() => setSeverityFilter(lvl)}
                                            className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-md border transition-colors cursor-pointer ${
                                                severityFilter === lvl
                                                    ? "bg-indigo-500/20 text-indigo-200 border-indigo-400/30"
                                                    : "bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200"
                                            }`}
                                        >
                                            {lvl}
                                        </button>
                                    ))}
                                </div>

                                <div className="custom-scroll max-h-[360px] overflow-y-auto space-y-2 pr-1">
                                    {filteredGaps.length === 0 ? (
                                        <p className="text-xs text-slate-500 text-center py-4">
                                            No gaps match this filter.
                                        </p>
                                    ) : (
                                        filteredGaps.map((gap, idx) => (
                                            <div
                                                key={idx}
                                                className="rounded-xl bg-[#0a101d] border border-slate-800/80 px-3 py-2.5 flex items-center justify-between gap-2"
                                            >
                                                <span className="text-xs font-medium text-slate-200 leading-snug">
                                                    {gap.skill}
                                                </span>
                                                <span className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-md border shrink-0 ${getSeverityStyle(gap.severity)}`}>
                                                    {gap.severity}
                                                </span>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        </aside>
                    </div>
                </main>
            )}
        </div>
    );
}
