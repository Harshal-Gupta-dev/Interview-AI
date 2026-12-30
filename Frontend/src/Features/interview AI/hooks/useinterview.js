import { useCallback, useContext } from "react";
import axios from "axios";
import { interviewContext } from "../interview.context";
import {
    generateInterviewReport,
    getAllInterviewReport,
    getInterviewReportbyId,
    generateResumePdf,
} from "../services/interview.api";
import { getApiErrorMessage } from "../../../lib/api";

export const useInterview = () => {
    const context = useContext(interviewContext);

    if (!context) {
        throw new Error("useInterview must be used inside an InterviewProvider");
    }

    const {
        loading,
        setLoading,
        loadingMore,
        setLoadingMore,
        report,
        setReport,
        reports,
        setReports,
        pagination,
        setPagination,
        reportsLoaded,
        setReportsLoaded,
        reportCacheRef,
    } = context;

    const generateReport = useCallback(
        async ({ jobDescription, selfDescription, resumeFile }) => {
            setLoading(true);
            try {
                const response = await generateInterviewReport({
                    jobDescription,
                    selfDescription,
                    resumeFile,
                });
                const finalReport = response?.interviewReport || response;
                if (finalReport && finalReport._id) {
                    reportCacheRef.current.set(finalReport._id, finalReport);
                    setReport(finalReport);
                    setReports((prev) => {
                        const summary = {
                            _id: finalReport._id,
                            title: finalReport.title,
                            matchScore: finalReport.matchScore,
                            createdAt: finalReport.createdAt || new Date().toISOString(),
                        };
                        return [summary, ...prev.filter((r) => r._id !== finalReport._id)];
                    });
                    setPagination((prev) => ({ ...prev, total: (prev.total || 0) + 1 }));
                    return { ok: true, report: finalReport };
                }
                return { ok: false, message: "Server returned an unexpected report format." };
            } catch (err) {
                return {
                    ok: false,
                    message: getApiErrorMessage(err, "Failed to generate interview report."),
                };
            } finally {
                setLoading(false);
            }
        },
        [reportCacheRef, setLoading, setPagination, setReport, setReports]
    );

    const getReportbyId = useCallback(
        async (interviewId, { signal, force = false } = {}) => {
            if (!interviewId) return { ok: false, message: "Missing report ID." };

            if (!force && reportCacheRef.current.has(interviewId)) {
                const cached = reportCacheRef.current.get(interviewId);
                setReport(cached);
                return { ok: true, report: cached, cached: true };
            }

            setLoading(true);
            setReport(null);
            try {
                const response = await getInterviewReportbyId(interviewId, signal);
                const finalReport = response?.interviewReport || response;
                if (finalReport) {
                    reportCacheRef.current.set(interviewId, finalReport);
                    setReport(finalReport);
                    return { ok: true, report: finalReport, cached: false };
                }
                return { ok: false, message: "Report not found." };
            } catch (err) {
                if (axios.isCancel(err)) {
                    return { ok: false, cancelled: true };
                }
                return {
                    ok: false,
                    message: getApiErrorMessage(err, "Failed to load interview report."),
                };
            } finally {
                if (!signal?.aborted) {
                    setLoading(false);
                }
            }
        },
        [reportCacheRef, setLoading, setReport]
    );

    const getAllReport = useCallback(
        async ({ page = 1, limit = 12, append = false, signal } = {}) => {
            if (append) {
                setLoadingMore(true);
            } else {
                setLoading(true);
            }
            try {
                const response = await getAllInterviewReport({ page, limit, signal });
                const list = response?.interviewReport;
                if (Array.isArray(list)) {
                    setReports((prev) => {
                        if (!append) return list;
                        const seen = new Set(prev.map((item) => item._id));
                        return [...prev, ...list.filter((item) => !seen.has(item._id))];
                    });
                }
                if (response?.pagination) {
                    setPagination(response.pagination);
                }
                setReportsLoaded(true);
                return { ok: true, reports: list || [] };
            } catch (err) {
                if (axios.isCancel(err)) {
                    return { ok: false, cancelled: true };
                }
                return {
                    ok: false,
                    message: getApiErrorMessage(err, "Could not load saved interview plans."),
                };
            } finally {
                if (!signal?.aborted) {
                    setLoading(false);
                    setLoadingMore(false);
                }
            }
        },
        [setLoading, setLoadingMore, setPagination, setReports, setReportsLoaded]
    );

    const getResumePdf = useCallback(async (interviewReportId) => {
        try {
            const blobData = await generateResumePdf(interviewReportId);
            const blob = new Blob([blobData], { type: "application/pdf" });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute("download", `resume_${interviewReportId}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            // Revoke object URL after browser initiates download to avoid memory leaks
            setTimeout(() => window.URL.revokeObjectURL(url), 1000);
            return { ok: true };
        } catch (err) {
            return {
                ok: false,
                message: getApiErrorMessage(err, "Failed to generate PDF resume."),
            };
        }
    }, []);

    return {
        loading,
        loadingMore,
        report,
        reports,
        pagination,
        reportsLoaded,
        setReport,
        generateReport,
        getReportbyId,
        getAllReport,
        getResumePdf,
    };
};
