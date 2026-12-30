import { apiClient } from "../../../lib/api";

export const startMockInterview = async ({ interviewId, difficulty = "medium", focus = "mixed", totalQuestions = 5 }) => {
    const response = await apiClient.post(
        `/api/mock-interview/start/${interviewId}`,
        { difficulty, focus, totalQuestions },
        { timeout: 60000 }
    );
    return response.data;
};

export const listMockInterviewsByReport = async (interviewId, signal) => {
    const response = await apiClient.get(`/api/mock-interview/report/${interviewId}`, { signal });
    return response.data;
};

export const getMockInterviewById = async (sessionId, signal) => {
    const response = await apiClient.get(`/api/mock-interview/${sessionId}`, { signal });
    return response.data;
};

export const submitMockAnswer = async ({ sessionId, answer }) => {
    const response = await apiClient.post(
        `/api/mock-interview/${sessionId}/answer`,
        { answer },
        { timeout: 60000 }
    );
    return response.data;
};

export const finishMockInterview = async (sessionId) => {
    const response = await apiClient.post(`/api/mock-interview/${sessionId}/finish`);
    return response.data;
};
