import { apiClient } from "../../../lib/api";

export const generateInterviewReport = async ({ jobDescription, selfDescription, resumeFile }) => {
    const formData = new FormData();
    formData.append("jobDescription", jobDescription);
    formData.append("selfDescription", selfDescription || "");
    if (resumeFile) {
        formData.append("resume", resumeFile);
    }

    const response = await apiClient.post("/api/interview/", formData, {
        timeout: 90000,
    });
    return response.data;
};

export const getInterviewReportbyId = async (interviewId, signal) => {
    const response = await apiClient.get(`/api/interview/report/${interviewId}`, {
        signal,
    });
    return response.data;
};

export const getAllInterviewReport = async ({ page = 1, limit = 12, signal } = {}) => {
    const response = await apiClient.get("/api/interview/", {
        params: { page, limit },
        signal,
    });
    return response.data;
};

export const generateResumePdf = async (interviewReportId) => {
    const response = await apiClient.post(`/api/interview/resume/pdf/${interviewReportId}`, null, {
        responseType: "blob",
        timeout: 90000,
    });
    return response.data;
};
