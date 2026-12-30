import { useCallback, useState } from "react";
import axios from "axios";
import {
    startMockInterview,
    listMockInterviewsByReport,
    getMockInterviewById,
    submitMockAnswer,
    finishMockInterview,
} from "../services/mockinterview.api";
import { getApiErrorMessage } from "../../../lib/api";

export const useMockInterview = () => {
    const [session, setSession] = useState(null);
    const [sessions, setSessions] = useState([]);
    const [loadingSessions, setLoadingSessions] = useState(false);
    const [loadingSession, setLoadingSession] = useState(false);
    const [starting, setStarting] = useState(false);
    const [sending, setSending] = useState(false);
    const [finishing, setFinishing] = useState(false);

    const fetchSessionsByReport = useCallback(async (interviewId, signal) => {
        if (!interviewId) return { ok: false, message: "Missing report ID." };
        setLoadingSessions(true);
        try {
            const data = await listMockInterviewsByReport(interviewId, signal);
            setSessions(Array.isArray(data?.sessions) ? data.sessions : []);
            return { ok: true, sessions: data?.sessions || [] };
        } catch (err) {
            if (axios.isCancel(err)) return { ok: false, cancelled: true };
            return { ok: false, message: getApiErrorMessage(err, "Failed to load past mock sessions.") };
        } finally {
            if (!signal?.aborted) setLoadingSessions(false);
        }
    }, []);

    const startSession = useCallback(async ({ interviewId, difficulty, focus, totalQuestions }) => {
        setStarting(true);
        try {
            const data = await startMockInterview({ interviewId, difficulty, focus, totalQuestions });
            if (data?.session) {
                setSession(data.session);
                setSessions((prev) => [data.session, ...prev.filter((s) => s._id !== data.session._id)]);
                return { ok: true, session: data.session };
            }
            return { ok: false, message: "Server returned an unexpected session response." };
        } catch (err) {
            return { ok: false, message: getApiErrorMessage(err, "Failed to start mock interview.") };
        } finally {
            setStarting(false);
        }
    }, []);

    const openSession = useCallback(async (sessionId, signal) => {
        if (!sessionId) return { ok: false, message: "Missing session ID." };
        setLoadingSession(true);
        try {
            const data = await getMockInterviewById(sessionId, signal);
            if (data?.session) {
                setSession(data.session);
                return { ok: true, session: data.session };
            }
            return { ok: false, message: "Mock interview session not found." };
        } catch (err) {
            if (axios.isCancel(err)) return { ok: false, cancelled: true };
            return { ok: false, message: getApiErrorMessage(err, "Failed to open session.") };
        } finally {
            if (!signal?.aborted) setLoadingSession(false);
        }
    }, []);

    const sendAnswer = useCallback(async ({ sessionId, answer }) => {
        setSending(true);
        try {
            const data = await submitMockAnswer({ sessionId, answer });
            if (data?.session) {
                setSession(data.session);
                setSessions((prev) =>
                    prev.map((s) => (s._id === data.session._id ? { ...s, ...data.session } : s))
                );
                return { ok: true, session: data.session, isCompleted: Boolean(data.isCompleted) };
            }
            return { ok: false, message: "Server returned an unexpected evaluation response." };
        } catch (err) {
            return { ok: false, message: getApiErrorMessage(err, "Failed to submit answer.") };
        } finally {
            setSending(false);
        }
    }, []);

    const finishSession = useCallback(async (sessionId) => {
        setFinishing(true);
        try {
            const data = await finishMockInterview(sessionId);
            if (data?.session) {
                setSession(data.session);
                setSessions((prev) =>
                    prev.map((s) => (s._id === data.session._id ? { ...s, ...data.session } : s))
                );
                return { ok: true, session: data.session };
            }
            return { ok: false, message: "Failed to end session." };
        } catch (err) {
            return { ok: false, message: getApiErrorMessage(err, "Failed to end session.") };
        } finally {
            setFinishing(false);
        }
    }, []);

    const closeActiveSession = useCallback(() => setSession(null), []);

    return {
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
    };
};
