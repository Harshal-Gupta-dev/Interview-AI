import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import Navbar from "../../../components/Navbar";
import { useMockInterview } from "../hooks/useMockInterview";

const MAX_ANSWER_LENGTH = 4000;

function scoreBadgeStyle(score, max = 10) {
    const pct = (score / max) * 100;
    if (pct >= 80) return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    if (pct >= 60) return "bg-amber-500/15 text-amber-300 border-amber-500/30";
    return "bg-rose-500/15 text-rose-300 border-rose-500/30";
}

function formatDate(dateStr) {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export default function MockInterview() {
    const { interview: interviewId } = useParams();
    return <MockInterviewView key={interviewId} interviewId={interviewId} />;
}

function MockInterviewView({ interviewId }) {
    const {
        session,
        sessions,
        loadingSessions,
        loadingSession,
        starting,
        sending,
        finishing,
        fetchSessionsByReport,
        startSession,
        openSession,
        sendAnswer,
        finishSession,
        closeActiveSession,
    } = useMockInterview();

    const [focus, setFocus] = useState("mixed");
    const [difficulty, setDifficulty] = useState("medium");
    const [totalQuestions, setTotalQuestions] = useState(5);
    const [draft, setDraft] = useState("");
    const [error, setError] = useState("");
    const [openSampleSet, setOpenSampleSet] = useState(() => new Set());

    const messagesEndRef = useRef(null);

    useEffect(() => {
        if (!interviewId) return undefined;
        const controller = new AbortController();
        fetchSessionsByReport(interviewId, controller.signal).then((res) => {
            if (!res.ok && !res.cancelled) {
                setError(res.message || "Could not load past mock sessions.");
            }
        });
        return () => controller.abort();
    }, [interviewId, fetchSessionsByReport]);

    useEffect(() => {
        if (session?.messages?.length) {
            messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
        }
    }, [session?.messages?.length, sending]);

    const handleStart = async () => {
        setError("");
        setOpenSampleSet(new Set());
        const res = await startSession({ interviewId, difficulty, focus, totalQuestions });
        if (!res.ok) {
            setError(res.message || "Could not start mock interview.");
        }
    };

    const handleOpenPast = async (sessionId) => {
        setError("");
        setOpenSampleSet(new Set());
        const res = await openSession(sessionId);
        if (!res.ok) {
            setError(res.message || "Could not open mock interview session.");
        }
    };

    const handleSend = async (e) => {
        if (e) e.preventDefault();
        if (!session || sending || session.status === "completed") return;

        const clean = draft.trim();
        if (!clean) {
            setError("Type your answer before sending.");
            return;
        }
        setError("");

        const res = await sendAnswer({ sessionId: session._id, answer: clean });
        if (res.ok) {
            setDraft("");
        } else {
            // Preserve draft text so user doesn't lose their typed answer
            setError(res.message || "Could not submit your answer. Please retry.");
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    const handleFinish = async () => {
        if (!session || finishing || session.status === "completed") return;
        setError("");
        const res = await finishSession(session._id);
        if (!res.ok) {
            setError(res.message || "Could not end session.");
        }
    };

    const toggleSample = (idx) => {
        setOpenSampleSet((prev) => {
            const next = new Set(prev);
            if (next.has(idx)) next.delete(idx);
            else next.add(idx);
            return next;
        });
    };

    const progressPct = session
        ? Math.min(100, Math.round((session.answeredCount / (session.totalQuestions || 1)) * 100))
        : 0;

    return (
        <div className="app-backdrop min-h-screen flex flex-col text-slate-100">
            <Navbar
                rightSlot={
                    <Link
                        to={`/interview/${interviewId}`}
                        className="text-xs font-medium text-slate-300 hover:text-white bg-slate-900/80 hover:bg-slate-800 border border-slate-700/80 px-3 py-1.5 rounded-lg transition-colors"
                    >
                        ← Back to Report
                    </Link>
                }
            />

            <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col animate-fade-in">
                {error && (
                    <div
                        role="alert"
                        className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-300 flex items-center justify-between gap-3"
                    >
                        <span>{error}</span>
                        <button
                            type="button"
                            onClick={() => setError("")}
                            className="hover:text-white cursor-pointer"
                            aria-label="Dismiss"
                        >
                            ✕
                        </button>
                    </div>
                )}

                {loadingSession ? (
                    <div className="space-y-4 py-6">
                        <div className="skeleton h-16 w-full rounded-2xl" />
                        <div className="skeleton h-28 w-3/4 rounded-2xl" />
                        <div className="skeleton h-24 w-2/3 ml-auto rounded-2xl" />
                    </div>
                ) : !session ? (
                    /* LOBBY: Setup new mock chat + past sessions */
                    <div className="space-y-8">
                        <section className="space-y-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-wider text-indigo-300 bg-indigo-500/10 border border-indigo-400/20 px-2.5 py-1 rounded-full">
                                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
                                Chat Mock Interview
                            </span>
                            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                                Practice live with your{" "}
                                <span className="bg-gradient-to-r from-indigo-400 to-teal-300 bg-clip-text text-transparent">
                                    AI interviewer
                                </span>
                            </h1>
                            <p className="text-sm text-slate-400 max-w-2xl">
                                Answer one question at a time in chat. Each reply is scored 0–10 with specific strengths,
                                concrete improvements, a model answer, and tailored follow-up questions.
                            </p>
                        </section>

                        <section className="rounded-2xl bg-[#0d1322]/90 border border-slate-800/80 p-6 shadow-2xl space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                                {/* Focus */}
                                <div className="space-y-2">
                                    <span className="block text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                        Interview Focus
                                    </span>
                                    <div className="grid grid-cols-3 gap-1.5">
                                        {["mixed", "technical", "behavioral"].map((opt) => (
                                            <button
                                                key={opt}
                                                type="button"
                                                onClick={() => setFocus(opt)}
                                                className={`py-2 px-2 rounded-xl text-xs font-semibold capitalize border transition-all cursor-pointer ${
                                                    focus === opt
                                                        ? "bg-indigo-500/20 text-indigo-200 border-indigo-400/40"
                                                        : "bg-[#0a101d] text-slate-400 border-slate-800 hover:text-slate-200"
                                                }`}
                                            >
                                                {opt}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* Difficulty */}
                                <div className="space-y-2">
                                    <span className="block text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                        Difficulty
                                    </span>
                                    <div className="grid grid-cols-3 gap-1.5">
                                        {["easy", "medium", "hard"].map((opt) => (
                                            <button
                                                key={opt}
                                                type="button"
                                                onClick={() => setDifficulty(opt)}
                                                className={`py-2 px-2 rounded-xl text-xs font-semibold capitalize border transition-all cursor-pointer ${
                                                    difficulty === opt
                                                        ? "bg-teal-500/15 text-teal-200 border-teal-400/35"
                                                        : "bg-[#0a101d] text-slate-400 border-slate-800 hover:text-slate-200"
                                                }`}
                                            >
                                                {opt}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* Question count */}
                                <div className="space-y-2">
                                    <span className="block text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                        Questions
                                    </span>
                                    <div className="grid grid-cols-3 gap-1.5">
                                        {[3, 5, 7].map((count) => (
                                            <button
                                                key={count}
                                                type="button"
                                                onClick={() => setTotalQuestions(count)}
                                                className={`py-2 px-2 rounded-xl text-xs font-mono font-bold border transition-all cursor-pointer ${
                                                    totalQuestions === count
                                                        ? "bg-indigo-500/20 text-indigo-200 border-indigo-400/40"
                                                        : "bg-[#0a101d] text-slate-400 border-slate-800 hover:text-slate-200"
                                                }`}
                                            >
                                                {count} Qs
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-5 border-t border-slate-800/70">
                                <span className="text-xs text-slate-400">
                                    Grounded in this report&apos;s job description, questions &amp; skill gaps
                                </span>
                                <button
                                    type="button"
                                    onClick={handleStart}
                                    disabled={starting}
                                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-indigo-400 hover:from-indigo-400 hover:to-teal-400 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 transition-all cursor-pointer disabled:opacity-60"
                                >
                                    {starting && (
                                        <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                                    )}
                                    <span>{starting ? "Starting Interview…" : "Start Chat Interview →"}</span>
                                </button>
                            </div>
                        </section>

                        {/* Past Sessions */}
                        <section className="space-y-3">
                            <h2 className="text-base font-bold text-white">Previous Sessions</h2>
                            {loadingSessions ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="skeleton h-20 rounded-xl" />
                                    <div className="skeleton h-20 rounded-xl" />
                                </div>
                            ) : sessions.length === 0 ? (
                                <div className="rounded-xl border border-dashed border-slate-800 bg-[#0d1322]/40 p-8 text-center text-xs text-slate-500">
                                    No mock interview sessions for this report yet. Start one above!
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {sessions.map((s) => (
                                        <button
                                            key={s._id}
                                            type="button"
                                            onClick={() => handleOpenPast(s._id)}
                                            className="text-left rounded-xl bg-[#0d1322]/90 border border-slate-800/80 hover:border-indigo-400/50 p-4 flex items-center justify-between gap-3 transition-all cursor-pointer"
                                        >
                                            <div className="min-w-0 space-y-1">
                                                <div className="flex items-center gap-2">
                                                    <span className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border ${
                                                        s.status === "completed"
                                                            ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/25"
                                                            : "bg-indigo-500/10 text-indigo-300 border-indigo-400/25"
                                                    }`}>
                                                        {s.status === "completed" ? "Completed" : "In Progress"}
                                                    </span>
                                                    <span className="text-[11px] font-mono text-slate-400 capitalize">
                                                        {s.focus} · {s.difficulty}
                                                    </span>
                                                </div>
                                                <p className="text-xs text-slate-300 font-medium">
                                                    {s.answeredCount}/{s.totalQuestions} answered · {formatDate(s.createdAt)}
                                                </p>
                                            </div>
                                            <div className="text-right shrink-0">
                                                {s.status === "completed" && s.overallScore != null ? (
                                                    <span className={`text-xs font-mono font-bold px-2.5 py-1 rounded-lg border ${scoreBadgeStyle(s.overallScore, 100)}`}>
                                                        {s.overallScore}/100
                                                    </span>
                                                ) : (
                                                    <span className="text-xs font-semibold text-indigo-400">
                                                        Resume →
                                                    </span>
                                                )}
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </section>
                    </div>
                ) : (
                    /* ACTIVE CHAT VIEW */
                    <div className="flex-1 flex flex-col rounded-2xl bg-[#0d1322]/90 border border-slate-800/80 shadow-2xl overflow-hidden min-h-[72vh] max-h-[calc(100vh-7rem)]">
                        {/* Chat Header */}
                        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-800/80 bg-[#0a101d]/80 flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <h1 className="text-sm font-bold text-white truncate max-w-[260px] sm:max-w-md">
                                        {session.title}
                                    </h1>
                                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-400/20">
                                        {session.focus}
                                    </span>
                                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-teal-500/15 text-teal-300 border border-teal-400/20">
                                        {session.difficulty}
                                    </span>
                                </div>
                                <div className="flex items-center gap-3 mt-1.5">
                                    <span className="text-[11px] font-mono text-slate-400">
                                        {session.status === "completed"
                                            ? `Completed · ${session.answeredCount}/${session.totalQuestions} answered`
                                            : `Progress: ${session.answeredCount}/${session.totalQuestions} answered`}
                                    </span>
                                    <div className="w-24 sm:w-36 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                                        <div
                                            className="h-full bg-gradient-to-r from-indigo-500 to-teal-400 transition-all duration-300"
                                            style={{ width: `${progressPct}%` }}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                {session.status !== "completed" && (
                                    <button
                                        type="button"
                                        onClick={handleFinish}
                                        disabled={finishing || sending}
                                        className="text-xs font-medium text-rose-300 hover:text-rose-200 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 px-3 py-1.5 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                        {finishing ? "Ending…" : "End Early"}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => {
                                        setError("");
                                        closeActiveSession();
                                    }}
                                    className="text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                                >
                                    All Sessions
                                </button>
                            </div>
                        </div>

                        {/* Chat Messages */}
                        <div className="flex-1 overflow-y-auto custom-scroll px-4 sm:px-6 py-5 space-y-5">
                            {session.status === "completed" && session.overallScore != null && (
                                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div>
                                        <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-300">
                                            Final Mock Interview Score
                                        </p>
                                        <p className="text-xs text-slate-300 mt-1">
                                            Review each answer&apos;s feedback card below, then start a new round to improve.
                                        </p>
                                    </div>
                                    <span className={`text-2xl font-extrabold font-mono px-4 py-1.5 rounded-xl border self-start sm:self-center ${scoreBadgeStyle(session.overallScore, 100)}`}>
                                        {session.overallScore}/100
                                    </span>
                                </div>
                            )}

                            {(session.messages || []).map((msg, idx) => {
                                if (msg.role === "interviewer") {
                                    return (
                                        <div key={idx} className="flex items-start gap-3 max-w-3xl animate-fade-in">
                                            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-teal-400 text-slate-950 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                                                AI
                                            </div>
                                            <div className="rounded-2xl rounded-tl-sm bg-[#131b2e] border border-slate-800 px-4 py-3 space-y-1.5">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-[10px] font-mono uppercase tracking-wider text-teal-300 font-bold">
                                                        Interviewer
                                                    </span>
                                                    {msg.questionNumber != null && (
                                                        <span className="text-[10px] font-mono text-indigo-300 bg-indigo-500/15 border border-indigo-400/20 px-1.5 py-0.5 rounded">
                                                            Q{msg.questionNumber} of {session.totalQuestions}
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-sm text-slate-100 leading-relaxed whitespace-pre-line">
                                                    {msg.content}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                }

                                const ev = msg.evaluation;
                                const sampleOpen = openSampleSet.has(idx);

                                return (
                                    <div key={idx} className="flex flex-col items-end gap-2.5 animate-fade-in">
                                        <div className="max-w-2xl rounded-2xl rounded-tr-sm bg-indigo-500/20 border border-indigo-400/30 px-4 py-3">
                                            <div className="text-[10px] font-mono uppercase tracking-wider text-indigo-300 font-bold mb-1">
                                                Your Answer
                                            </div>
                                            <p className="text-sm text-slate-100 leading-relaxed whitespace-pre-line">
                                                {msg.content}
                                            </p>
                                        </div>

                                        {ev && (
                                            <div className="w-full max-w-2xl rounded-xl bg-[#0a101d] border border-slate-800/90 p-4 space-y-3 text-xs">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold">
                                                        Instant Feedback
                                                    </span>
                                                    <span className={`font-mono font-bold text-xs px-2.5 py-0.5 rounded-full border ${scoreBadgeStyle(ev.score, 10)}`}>
                                                        Score: {ev.score}/10
                                                    </span>
                                                </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                    {ev.strengths?.length > 0 && (
                                                        <div className="space-y-1">
                                                            <div className="text-[10px] font-mono uppercase text-emerald-400 font-semibold">
                                                                Strengths
                                                            </div>
                                                            <ul className="space-y-1 text-slate-300">
                                                                {ev.strengths.map((st, sIdx) => (
                                                                    <li key={sIdx} className="flex gap-1.5">
                                                                        <span className="text-emerald-400 shrink-0">✓</span>
                                                                        <span>{st}</span>
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        </div>
                                                    )}

                                                    {ev.improvements?.length > 0 && (
                                                        <div className="space-y-1">
                                                            <div className="text-[10px] font-mono uppercase text-amber-400 font-semibold">
                                                                Improvements
                                                            </div>
                                                            <ul className="space-y-1 text-slate-300">
                                                                {ev.improvements.map((im, iIdx) => (
                                                                    <li key={iIdx} className="flex gap-1.5">
                                                                        <span className="text-amber-400 shrink-0">→</span>
                                                                        <span>{im}</span>
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        </div>
                                                    )}
                                                </div>

                                                {ev.sampleAnswer && (
                                                    <div className="pt-2 border-t border-slate-800/80">
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleSample(idx)}
                                                            className="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 cursor-pointer"
                                                        >
                                                            {sampleOpen ? "Hide ideal answer ▴" : "View ideal answer ▾"}
                                                        </button>
                                                        {sampleOpen && (
                                                            <p className="mt-2 rounded-lg bg-[#0d1322] border border-slate-800 p-3 text-slate-200 leading-relaxed">
                                                                {ev.sampleAnswer}
                                                            </p>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}

                            {sending && (
                                <div className="flex items-start gap-3 animate-fade-in">
                                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-teal-400 text-slate-950 font-bold text-xs flex items-center justify-center shrink-0">
                                        AI
                                    </div>
                                    <div className="rounded-2xl rounded-tl-sm bg-[#131b2e] border border-slate-800 px-4 py-3 flex items-center gap-2 text-xs text-slate-400">
                                        <span className="w-3.5 h-3.5 rounded-full border-2 border-slate-600 border-t-teal-400 animate-spin" />
                                        <span>Scoring your answer and preparing the next question…</span>
                                    </div>
                                </div>
                            )}

                            <div ref={messagesEndRef} />
                        </div>

                        {/* Chat Composer */}
                        {session.status === "completed" ? (
                            <div className="px-4 sm:px-6 py-4 border-t border-slate-800/80 bg-[#0a101d]/80 flex flex-wrap items-center justify-between gap-3">
                                <span className="text-xs text-slate-400">
                                    This mock interview session has ended.
                                </span>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={closeActiveSession}
                                        className="rounded-xl bg-indigo-500 hover:bg-indigo-400 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                                    >
                                        Start New Session
                                    </button>
                                    <Link
                                        to={`/interview/${interviewId}`}
                                        className="rounded-xl bg-slate-800 hover:bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-200"
                                    >
                                        Back to Report
                                    </Link>
                                </div>
                            </div>
                        ) : (
                            <form
                                onSubmit={handleSend}
                                className="px-4 sm:px-6 py-3.5 border-t border-slate-800/80 bg-[#0a101d]/90"
                            >
                                <div className="flex items-end gap-2.5">
                                    <textarea
                                        value={draft}
                                        onChange={(e) => setDraft(e.target.value)}
                                        onKeyDown={handleKeyDown}
                                        maxLength={MAX_ANSWER_LENGTH}
                                        rows={2}
                                        disabled={sending}
                                        placeholder="Type your answer here… (Enter to send, Shift+Enter for new line)"
                                        className="custom-scroll flex-1 rounded-xl bg-[#0d1322] border border-slate-800 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 resize-none disabled:opacity-60"
                                    />
                                    <button
                                        type="submit"
                                        disabled={sending || !draft.trim()}
                                        className="rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:bg-slate-800 disabled:text-slate-500 px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-500/15 transition-all cursor-pointer disabled:cursor-not-allowed shrink-0 h-[44px]"
                                    >
                                        {sending ? "Sending…" : "Send"}
                                    </button>
                                </div>
                                <div className="flex justify-between text-[10px] font-mono text-slate-500 mt-1.5">
                                    <span>Enter to send · Shift+Enter for new line</span>
                                    <span>{draft.length} / {MAX_ANSWER_LENGTH}</span>
                                </div>
                            </form>
                        )}
                    </div>
                )}
            </main>
        </div>
    );
}
