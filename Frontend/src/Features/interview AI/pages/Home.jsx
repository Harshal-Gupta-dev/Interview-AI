import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import Navbar from "../../../components/Navbar";
import { useInterview } from "../hooks/useinterview";

const MAX_FILE_BYTES = 3 * 1024 * 1024;

function getScoreBadgeClass(score) {
    if (score >= 80) return "bg-emerald-500/10 text-emerald-300 border-emerald-500/25";
    if (score >= 60) return "bg-amber-500/10 text-amber-300 border-amber-500/25";
    return "bg-rose-500/10 text-rose-300 border-rose-500/25";
}

function formatBytes(bytes) {
    if (!bytes) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateLabel(dateStr) {
    if (!dateStr) return "Saved plan";
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return "Saved plan";
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export default function Home() {
    const {
        loading,
        loadingMore,
        generateReport,
        reports,
        pagination,
        reportsLoaded,
        getAllReport,
    } = useInterview();

    const [jobDescription, setJobDescription] = useState("");
    const [selfDescription, setSelfDescription] = useState("");
    const [resumeFile, setResumeFile] = useState(null);
    const [isDragging, setIsDragging] = useState(false);
    const [isGenerating, setIsGenerating] = useState(false);
    const [genStep, setGenStep] = useState(0);
    const [formError, setFormError] = useState("");
    const [listError, setListError] = useState("");

    const navigate = useNavigate();
    const fileInputRef = useRef(null);

    useEffect(() => {
        const controller = new AbortController();
        (async () => {
            const res = await getAllReport({ page: 1, limit: 12, signal: controller.signal });
            if (!res.ok && !res.cancelled) {
                setListError(res.message || "Could not load your saved plans.");
            }
        })();
        return () => controller.abort();
    }, [getAllReport]);

    useEffect(() => {
        if (!isGenerating) {
            return undefined;
        }
        const t1 = setTimeout(() => setGenStep(1), 4000);
        const t2 = setTimeout(() => setGenStep(2), 11000);
        return () => {
            clearTimeout(t1);
            clearTimeout(t2);
        };
    }, [isGenerating]);

    const avgScore = useMemo(() => {
        if (!reports.length) return null;
        const sum = reports.reduce((acc, r) => acc + (Number(r.matchScore) || 0), 0);
        return Math.round(sum / reports.length);
    }, [reports]);

    const validateAndSetFile = (file) => {
        setFormError("");
        if (!file) return;
        const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
        if (!isPdf) {
            setFormError("Please upload a PDF file only (.pdf). DOCX is not supported yet.");
            return;
        }
        if (file.size > MAX_FILE_BYTES) {
            setFormError("Resume file is too large. Maximum allowed size is 3 MB.");
            return;
        }
        setResumeFile(file);
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = () => setIsDragging(false);

    const handleDrop = (e) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer?.files?.[0];
        if (file) validateAndSetFile(file);
    };

    const handleFileChange = (e) => {
        const file = e.target?.files?.[0];
        if (file) validateAndSetFile(file);
        e.target.value = "";
    };

    const handleGenerateReport = async (e) => {
        e.preventDefault();
        setFormError("");

        if (!jobDescription.trim()) {
            setFormError("Please paste the target job description first.");
            return;
        }
        if (!resumeFile && !selfDescription.trim()) {
            setFormError("Please upload a PDF resume or add a short self-description.");
            return;
        }

        setGenStep(0);
        setIsGenerating(true);
        const result = await generateReport({
            selfDescription: selfDescription.trim(),
            jobDescription: jobDescription.trim(),
            resumeFile,
        });

        if (result.ok && result.report?._id) {
            navigate(`/interview/${result.report._id}`);
        } else {
            setIsGenerating(false);
            setFormError(result.message || "Failed to generate interview report. Please try again.");
        }
    };

    const handleLoadMore = async () => {
        setListError("");
        const nextPage = (pagination?.page || 1) + 1;
        const res = await getAllReport({ page: nextPage, limit: pagination?.limit || 12, append: true });
        if (!res.ok) {
            setListError(res.message || "Failed to load more plans.");
        }
    };

    if (isGenerating) {
        const steps = [
            "Parsing job description & candidate profile",
            "Identifying skill gaps & technical drill topics",
            "Building behavioral answers & day-wise roadmap",
        ];
        return (
            <main className="app-backdrop min-h-screen w-full text-slate-100 flex flex-col items-center justify-center px-4">
                <div className="w-full max-w-md rounded-2xl bg-[#0d1322]/90 border border-slate-800/80 p-8 shadow-2xl text-center">
                    <div className="relative mx-auto w-14 h-14 mb-5">
                        <div className="absolute inset-0 rounded-full border-2 border-indigo-500/20" />
                        <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-indigo-400 border-r-teal-400 animate-spin" />
                    </div>
                    <h1 className="text-xl font-bold tracking-tight text-white">
                        Building your interview plan
                    </h1>
                    <p className="text-xs text-slate-400 mt-1.5 mb-6">
                        Tailoring questions, gap severity, and preparation roadmap…
                    </p>
                    <div className="space-y-2.5 text-left">
                        {steps.map((label, idx) => {
                            const done = idx < genStep;
                            const active = idx === genStep;
                            return (
                                <div
                                    key={label}
                                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-xs transition-all ${
                                        done
                                            ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                                            : active
                                                ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-200"
                                                : "bg-slate-900/40 border-slate-800/60 text-slate-500"
                                    }`}
                                >
                                    <span className="font-mono text-[11px] font-bold">
                                        {done ? "✓" : active ? "●" : "○"}
                                    </span>
                                    <span className="font-medium">{label}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </main>
        );
    }

    return (
        <div className="app-backdrop min-h-screen flex flex-col text-slate-100">
            <Navbar />

            <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10 animate-fade-in">
                {/* Hero Header + Stats */}
                <section className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                    <div className="max-w-2xl space-y-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-wider text-teal-300 bg-teal-400/10 border border-teal-400/20 px-2.5 py-1 rounded-full">
                            <span className="w-1.5 h-1.5 rounded-full bg-teal-400" />
                            AI Interview Studio
                        </span>
                        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                            Build your custom{" "}
                            <span className="bg-gradient-to-r from-indigo-400 to-teal-300 bg-clip-text text-transparent">
                                interview strategy
                            </span>
                        </h1>
                        <p className="text-sm text-slate-400 leading-relaxed">
                            Compare any job description against your profile to get tailored technical drills,
                            behavioral frameworks, skill-gap scoring, and an ATS-ready resume.
                        </p>
                    </div>

                    {reportsLoaded && (
                        <div className="flex items-center gap-3 shrink-0">
                            <div className="rounded-xl bg-[#0d1322]/90 border border-slate-800/80 px-4 py-2.5 min-w-[100px]">
                                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                                    Saved Plans
                                </div>
                                <div className="text-xl font-bold text-white font-mono">
                                    {pagination?.total ?? reports.length}
                                </div>
                            </div>
                            <div className="rounded-xl bg-[#0d1322]/90 border border-slate-800/80 px-4 py-2.5 min-w-[100px]">
                                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                                    Avg Match
                                </div>
                                <div className="text-xl font-bold text-teal-300 font-mono">
                                    {avgScore !== null ? `${avgScore}%` : "—"}
                                </div>
                            </div>
                        </div>
                    )}
                </section>

                {/* Strategy Builder Card */}
                <section className="rounded-2xl bg-[#0d1322]/90 backdrop-blur-xl border border-slate-800/80 shadow-2xl shadow-black/30 p-5 sm:p-7">
                    <form onSubmit={handleGenerateReport} className="space-y-6">
                        {formError && (
                            <div
                                role="alert"
                                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-300 flex items-center justify-between gap-3"
                            >
                                <span>{formError}</span>
                                <button
                                    type="button"
                                    onClick={() => setFormError("")}
                                    className="text-rose-300/70 hover:text-rose-200 cursor-pointer"
                                    aria-label="Dismiss error"
                                >
                                    ✕
                                </button>
                            </div>
                        )}

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            {/* Left: Target Job Description */}
                            <div className="flex flex-col">
                                <div className="flex items-center justify-between mb-2">
                                    <label
                                        htmlFor="jd-input"
                                        className="flex items-center gap-2 text-xs font-semibold text-slate-200 uppercase tracking-wider"
                                    >
                                        <span className="w-2 h-2 rounded-full bg-indigo-400" />
                                        Target Job Description
                                    </label>
                                    <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-indigo-300 bg-indigo-500/10 border border-indigo-400/20 px-2 py-0.5 rounded">
                                        Required
                                    </span>
                                </div>

                                <div className="flex-1 flex flex-col">
                                    <textarea
                                        id="jd-input"
                                        value={jobDescription}
                                        onChange={(e) => setJobDescription(e.target.value)}
                                        maxLength={5000}
                                        className="custom-scroll w-full flex-1 min-h-[260px] rounded-xl bg-[#0a101d] border border-slate-800 px-4 py-3 text-sm text-slate-200 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 resize-none transition-all"
                                        placeholder={`Paste the full job description here...\n\ne.g. "Senior Backend Engineer — Node.js, MongoDB, caching, API latency optimization, and distributed systems..."`}
                                    />
                                    <div className="flex items-center justify-between mt-1.5 text-[11px] font-mono text-slate-500">
                                        <span>Include required skills & responsibilities for best accuracy</span>
                                        <span>{jobDescription.length} / 5000</span>
                                    </div>
                                </div>
                            </div>

                            {/* Right: Profile Details */}
                            <div className="flex flex-col justify-between space-y-4">
                                <div>
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="flex items-center gap-2 text-xs font-semibold text-slate-200 uppercase tracking-wider">
                                            <span className="w-2 h-2 rounded-full bg-teal-400" />
                                            Your Resume (PDF)
                                        </span>
                                        <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-teal-300 bg-teal-400/10 border border-teal-400/20 px-2 py-0.5 rounded">
                                            Best Results
                                        </span>
                                    </div>

                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        onChange={handleFileChange}
                                        accept=".pdf,application/pdf"
                                        className="hidden"
                                    />

                                    <div
                                        onClick={() => fileInputRef.current?.click()}
                                        onDragOver={handleDragOver}
                                        onDragLeave={handleDragLeave}
                                        onDrop={handleDrop}
                                        role="button"
                                        tabIndex={0}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter" || e.key === " ") {
                                                e.preventDefault();
                                                fileInputRef.current?.click();
                                            }
                                        }}
                                        className={`rounded-xl border-2 border-dashed p-5 flex items-center justify-between gap-3 cursor-pointer transition-all ${
                                            resumeFile
                                                ? "border-emerald-500/45 bg-emerald-500/5"
                                                : isDragging
                                                    ? "border-indigo-400 bg-indigo-500/10"
                                                    : "border-slate-800 bg-[#0a101d] hover:border-slate-600 hover:bg-[#0e1526]"
                                        }`}
                                    >
                                        {resumeFile ? (
                                            <>
                                                <div className="min-w-0">
                                                    <p className="text-xs font-semibold text-emerald-300 truncate">
                                                        {resumeFile.name}
                                                    </p>
                                                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                                                        PDF · {formatBytes(resumeFile.size)}
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setResumeFile(null);
                                                    }}
                                                    className="shrink-0 text-[11px] font-semibold text-slate-300 hover:text-rose-300 bg-slate-800/80 hover:bg-rose-500/15 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                                                >
                                                    Remove
                                                </button>
                                            </>
                                        ) : (
                                            <div className="w-full flex flex-col items-center text-center py-2">
                                                <div className="w-9 h-9 rounded-lg bg-slate-800/80 border border-slate-700/80 flex items-center justify-center text-indigo-300 mb-2">
                                                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                                        <polyline points="17 8 12 3 7 8" />
                                                        <line x1="12" y1="3" x2="12" y2="15" />
                                                    </svg>
                                                </div>
                                                <span className="text-xs font-semibold text-slate-200">
                                                    Click to upload or drag &amp; drop
                                                </span>
                                                <span className="text-[11px] text-slate-500 mt-0.5">
                                                    PDF only · Maximum 3 MB
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="relative flex items-center">
                                    <div className="flex-grow border-t border-slate-800/80" />
                                    <span className="px-3 text-[10px] font-mono font-bold uppercase tracking-widest text-slate-500">
                                        or add context
                                    </span>
                                    <div className="flex-grow border-t border-slate-800/80" />
                                </div>

                                <div>
                                    <label
                                        htmlFor="self-desc-input"
                                        className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5"
                                    >
                                        Quick Self-Description
                                    </label>
                                    <textarea
                                        id="self-desc-input"
                                        value={selfDescription}
                                        onChange={(e) => setSelfDescription(e.target.value)}
                                        rows={4}
                                        placeholder="Summarize your years of experience, tech stack, and standout projects…"
                                        className="custom-scroll w-full rounded-xl bg-[#0a101d] border border-slate-800 px-4 py-3 text-sm text-slate-200 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 resize-none transition-all"
                                    />
                                </div>

                                <p className="text-[11px] text-slate-400 bg-indigo-500/5 border border-indigo-400/15 rounded-lg px-3 py-2">
                                    Provide either a <span className="text-slate-200 font-medium">PDF resume</span> or a{" "}
                                    <span className="text-slate-200 font-medium">self-description</span> (both gives the strongest match analysis).
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-5 border-t border-slate-800/70">
                            <span className="text-xs text-slate-400">
                                Generates technical drills, behavioral answers, skill gaps &amp; prep roadmap
                            </span>

                            <button
                                type="submit"
                                disabled={isGenerating}
                                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-indigo-400 hover:from-indigo-400 hover:to-teal-400 text-white font-semibold text-sm px-6 py-2.5 shadow-lg shadow-indigo-500/20 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60"
                            >
                                <span>Generate Strategy</span>
                                <span aria-hidden="true">→</span>
                            </button>
                        </div>
                    </form>
                </section>

                {/* Archive History Grid */}
                <section className="space-y-4 pb-6">
                    <div className="flex items-center justify-between gap-4">
                        <div>
                            <h2 className="text-lg font-bold tracking-tight text-white">
                                Your Saved Plans
                            </h2>
                            <p className="text-xs text-slate-400">
                                Previously generated blueprints cached for instant reopening
                            </p>
                        </div>
                        {pagination?.total > 0 && (
                            <span className="text-[11px] font-mono text-slate-400 bg-slate-900 border border-slate-800 px-2.5 py-1 rounded-full">
                                Showing {reports.length} of {pagination.total}
                            </span>
                        )}
                    </div>

                    {listError && (
                        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-300">
                            {listError}
                        </div>
                    )}

                    {loading && !reportsLoaded ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {Array.from({ length: 6 }).map((_, i) => (
                                <div key={i} className="rounded-xl border border-slate-800/70 bg-[#0d1322] p-5 space-y-3">
                                    <div className="flex justify-between">
                                        <div className="skeleton h-4 w-20 rounded" />
                                        <div className="skeleton h-5 w-16 rounded-full" />
                                    </div>
                                    <div className="skeleton h-4 w-4/5 rounded" />
                                    <div className="skeleton h-4 w-3/5 rounded" />
                                    <div className="skeleton h-3 w-24 rounded mt-4" />
                                </div>
                            ))}
                        </div>
                    ) : reports.length > 0 ? (
                        <>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                {reports.map((singleReport) => {
                                    const score = Number(singleReport.matchScore) || 0;
                                    const title = singleReport.title || "Custom Interview Blueprint";
                                    return (
                                        <button
                                            key={singleReport._id}
                                            type="button"
                                            onClick={() => navigate(`/interview/${singleReport._id}`)}
                                            className="text-left group rounded-xl bg-[#0d1322]/90 border border-slate-800/80 hover:border-indigo-400/50 hover:-translate-y-0.5 p-5 shadow-md hover:shadow-xl hover:shadow-indigo-950/30 transition-all duration-200 flex flex-col justify-between min-h-[140px] cursor-pointer"
                                        >
                                            <div>
                                                <div className="flex items-center justify-between gap-2 mb-3">
                                                    <span className="text-[11px] font-mono text-slate-500">
                                                        {formatDateLabel(singleReport.createdAt)}
                                                    </span>
                                                    <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-full border ${getScoreBadgeClass(score)}`}>
                                                        {score}% match
                                                    </span>
                                                </div>
                                                <h3 className="text-sm font-semibold text-slate-100 group-hover:text-white line-clamp-2 leading-snug">
                                                    {title}
                                                </h3>
                                            </div>
                                            <div className="flex items-center justify-between pt-3 mt-4 border-t border-slate-800/70 text-xs">
                                                <span className="text-slate-500 font-mono text-[10px] uppercase tracking-wider">
                                                    Interview Report
                                                </span>
                                                <span className="text-indigo-400 font-semibold group-hover:translate-x-0.5 transition-transform">
                                                    Open →
                                                </span>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>

                            {pagination?.hasMore && (
                                <div className="flex justify-center pt-2">
                                    <button
                                        type="button"
                                        onClick={handleLoadMore}
                                        disabled={loadingMore}
                                        className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 px-5 py-2 text-xs font-semibold text-slate-200 transition-colors cursor-pointer disabled:opacity-60"
                                    >
                                        {loadingMore && (
                                            <span className="w-3.5 h-3.5 rounded-full border-2 border-slate-500 border-t-indigo-400 animate-spin" />
                                        )}
                                        <span>{loadingMore ? "Loading…" : "Load more plans"}</span>
                                    </button>
                                </div>
                            )}
                        </>
                    ) : (
                        <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0d1322]/40 py-12 px-4 text-center">
                            <p className="text-sm font-semibold text-slate-300">
                                No interview plans yet
                            </p>
                            <p className="text-xs text-slate-500 mt-1">
                                Paste a job description above and generate your first tailored report.
                            </p>
                        </div>
                    )}
                </section>
            </main>
        </div>
    );
}
