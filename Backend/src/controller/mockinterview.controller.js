const mongoose = require("mongoose")
const interviewReportModel = require("../models/interviewreport.model")
const mockInterviewModel = require("../models/mockinterview.model")
const { startMockInterview, evaluateMockAnswer } = require("../services/ai.service")

const ALLOWED_DIFFICULTIES = new Set(["easy", "medium", "hard"])
const ALLOWED_FOCUS = new Set(["mixed", "technical", "behavioral"])
const MAX_ANSWER_LENGTH = 4000

function computeOverallScore(messages = []) {
    const scores = messages
        .filter((m) => m.role === "candidate" && m.evaluation && typeof m.evaluation.score === "number")
        .map((m) => m.evaluation.score)
    if (!scores.length) return 0
    const avg = scores.reduce((sum, s) => sum + s, 0) / scores.length
    return Math.round(avg * 10)
}

/**
 * @description Start a new chat-based mock interview session grounded in an interview report
 */
async function startMockInterviewController(req, res) {
    try {
        const { interviewId } = req.params
        if (!mongoose.Types.ObjectId.isValid(interviewId)) {
            return res.status(400).json({ message: "Invalid report ID" })
        }

        const rawDifficulty = String(req.body?.difficulty || "medium").toLowerCase()
        const rawFocus = String(req.body?.focus || "mixed").toLowerCase()
        const rawTotal = Number.parseInt(req.body?.totalQuestions, 10)

        const difficulty = ALLOWED_DIFFICULTIES.has(rawDifficulty) ? rawDifficulty : "medium"
        const focus = ALLOWED_FOCUS.has(rawFocus) ? rawFocus : "mixed"
        const totalQuestions = Number.isFinite(rawTotal) ? Math.max(1, Math.min(10, rawTotal)) : 5

        const report = await interviewReportModel
            .findOne({ _id: interviewId, user: req.user.id })
            .select("title jobDescription skillGaps technicalQuestion behavioralQuestion")
            .lean()

        if (!report) {
            return res.status(404).json({ message: "Interview report not found" })
        }

        const aiStart = await startMockInterview({
            title: report.title,
            jobDescription: report.jobDescription,
            skillGaps: report.skillGaps,
            technicalQuestion: report.technicalQuestion,
            behavioralQuestion: report.behavioralQuestion,
            difficulty,
            focus,
            totalQuestions,
        })

        const firstContent = aiStart.greeting
            ? `${aiStart.greeting}\n\n${aiStart.firstQuestion}`
            : aiStart.firstQuestion

        const session = await mockInterviewModel.create({
            user: req.user.id,
            interviewReport: report._id,
            title: report.title,
            difficulty,
            focus,
            totalQuestions,
            answeredCount: 0,
            status: "in_progress",
            messages: [
                {
                    role: "interviewer",
                    content: firstContent,
                    questionNumber: 1,
                    createdAt: new Date(),
                }
            ]
        })

        return res.status(201).json({
            message: "Mock interview started",
            session,
        })
    } catch (error) {
        const status = error.statusCode || 500
        console.error("Start mock interview error:", error.message)
        return res.status(status).json({
            message: status === 503 ? error.message : "Failed to start mock interview",
            error: error.message,
        })
    }
}

/**
 * @description List a user's mock interview sessions for a given interview report
 */
async function listMockInterviewsByReportController(req, res) {
    try {
        const { interviewId } = req.params
        if (!mongoose.Types.ObjectId.isValid(interviewId)) {
            return res.status(400).json({ message: "Invalid report ID" })
        }

        const sessions = await mockInterviewModel
            .find({ user: req.user.id, interviewReport: interviewId })
            .sort({ createdAt: -1 })
            .limit(20)
            .select("_id title difficulty focus totalQuestions answeredCount status overallScore createdAt updatedAt")
            .lean()

        return res.status(200).json({
            message: "Mock interviews fetched successfully",
            sessions,
        })
    } catch (error) {
        console.error("List mock interviews error:", error.message)
        return res.status(500).json({ message: "Failed to fetch mock interviews" })
    }
}

/**
 * @description Fetch a single mock interview session with full message history
 */
async function getMockInterviewByIdController(req, res) {
    try {
        const { sessionId } = req.params
        if (!mongoose.Types.ObjectId.isValid(sessionId)) {
            return res.status(400).json({ message: "Invalid session ID" })
        }

        const session = await mockInterviewModel
            .findOne({ _id: sessionId, user: req.user.id })
            .lean()

        if (!session) {
            return res.status(404).json({ message: "Mock interview session not found" })
        }

        return res.status(200).json({
            message: "Mock interview session fetched",
            session,
        })
    } catch (error) {
        console.error("Get mock interview error:", error.message)
        return res.status(500).json({ message: "Failed to fetch mock interview session" })
    }
}

/**
 * @description Submit a candidate chat answer, evaluate it, and return next question or final summary
 */
async function submitMockAnswerController(req, res) {
    try {
        const { sessionId } = req.params
        if (!mongoose.Types.ObjectId.isValid(sessionId)) {
            return res.status(400).json({ message: "Invalid session ID" })
        }

        const answer = String(req.body?.answer || "").trim()
        if (!answer) {
            return res.status(400).json({ message: "Answer cannot be empty" })
        }
        if (answer.length > MAX_ANSWER_LENGTH) {
            return res.status(400).json({ message: `Answer must be under ${MAX_ANSWER_LENGTH} characters` })
        }

        const session = await mockInterviewModel.findOne({ _id: sessionId, user: req.user.id })
        if (!session) {
            return res.status(404).json({ message: "Mock interview session not found" })
        }
        if (session.status === "completed") {
            return res.status(400).json({ message: "This mock interview session is already completed" })
        }

        const report = await interviewReportModel
            .findOne({ _id: session.interviewReport, user: req.user.id })
            .select("skillGaps")
            .lean()

        const lastInterviewerMsg = [...session.messages]
            .reverse()
            .find((m) => m.role === "interviewer")
        const currentQuestion = lastInterviewerMsg?.content || "Tell me about your relevant experience."

        const nextAnsweredCount = session.answeredCount + 1
        const isLastQuestion = nextAnsweredCount >= session.totalQuestions

        const aiEval = await evaluateMockAnswer({
            title: session.title,
            difficulty: session.difficulty,
            focus: session.focus,
            skillGaps: report?.skillGaps || [],
            history: session.messages,
            currentQuestion,
            candidateAnswer: answer,
            nextQuestionNumber: nextAnsweredCount + 1,
            totalQuestions: session.totalQuestions,
            isLastQuestion,
        })

        const evaluation = {
            score: Math.max(0, Math.min(10, Math.round(Number(aiEval.score) || 0))),
            strengths: Array.isArray(aiEval.strengths) ? aiEval.strengths.slice(0, 4) : [],
            improvements: Array.isArray(aiEval.improvements) ? aiEval.improvements.slice(0, 4) : [],
            sampleAnswer: String(aiEval.sampleAnswer || ""),
        }

        session.messages.push({
            role: "candidate",
            content: answer,
            evaluation,
            createdAt: new Date(),
        })
        session.answeredCount = nextAnsweredCount

        if (isLastQuestion) {
            session.status = "completed"
            session.overallScore = computeOverallScore(session.messages)
            session.summary = String(aiEval.closingSummary || "Great effort completing this mock interview session.")
            session.messages.push({
                role: "interviewer",
                content: session.summary,
                questionNumber: null,
                createdAt: new Date(),
            })
        } else {
            const nextQuestion = String(aiEval.nextQuestion || "").trim() ||
                "Can you walk me through a challenging technical problem you solved recently?"
            session.messages.push({
                role: "interviewer",
                content: nextQuestion,
                questionNumber: nextAnsweredCount + 1,
                createdAt: new Date(),
            })
        }

        await session.save()

        return res.status(200).json({
            message: isLastQuestion ? "Mock interview completed" : "Answer evaluated",
            session,
            evaluation,
            isCompleted: isLastQuestion,
        })
    } catch (error) {
        const status = error.statusCode || 500
        console.error("Submit mock answer error:", error.message)
        return res.status(status).json({
            message: status === 503 ? error.message : "Failed to evaluate answer",
            error: error.message,
        })
    }
}

/**
 * @description End an in-progress mock interview session early and compute final score
 */
async function finishMockInterviewController(req, res) {
    try {
        const { sessionId } = req.params
        if (!mongoose.Types.ObjectId.isValid(sessionId)) {
            return res.status(400).json({ message: "Invalid session ID" })
        }

        const session = await mockInterviewModel.findOne({ _id: sessionId, user: req.user.id })
        if (!session) {
            return res.status(404).json({ message: "Mock interview session not found" })
        }

        if (session.status !== "completed") {
            session.status = "completed"
            session.overallScore = computeOverallScore(session.messages)
            session.summary = session.answeredCount > 0
                ? `Session ended early after ${session.answeredCount} of ${session.totalQuestions} questions. Review your inline feedback above to strengthen weak areas.`
                : "Session ended before any answers were submitted."
            session.messages.push({
                role: "interviewer",
                content: session.summary,
                questionNumber: null,
                createdAt: new Date(),
            })
            await session.save()
        }

        return res.status(200).json({
            message: "Mock interview ended",
            session,
        })
    } catch (error) {
        console.error("Finish mock interview error:", error.message)
        return res.status(500).json({ message: "Failed to end mock interview" })
    }
}

module.exports = {
    startMockInterviewController,
    listMockInterviewsByReportController,
    getMockInterviewByIdController,
    submitMockAnswerController,
    finishMockInterviewController,
}
