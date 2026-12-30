const express = require("express")
const mockInterviewRouter = express.Router()
const userAuthMiddleware = require("../middlewares/auth.middlewares")
const mockInterviewController = require("../controller/mockinterview.controller")

/**
 * @route POST /api/mock-interview/start/:interviewId
 * @description Start a new chat-based mock interview session
 * @access private
 */
mockInterviewRouter.post("/start/:interviewId", userAuthMiddleware.authUser, mockInterviewController.startMockInterviewController)

/**
 * @route GET /api/mock-interview/report/:interviewId
 * @description List user's mock interview sessions for a specific report
 * @access private
 */
mockInterviewRouter.get("/report/:interviewId", userAuthMiddleware.authUser, mockInterviewController.listMockInterviewsByReportController)

/**
 * @route GET /api/mock-interview/:sessionId
 * @description Get a single mock interview session with chat history
 * @access private
 */
mockInterviewRouter.get("/:sessionId", userAuthMiddleware.authUser, mockInterviewController.getMockInterviewByIdController)

/**
 * @route POST /api/mock-interview/:sessionId/answer
 * @description Submit a candidate chat reply and receive AI score/feedback + next question
 * @access private
 */
mockInterviewRouter.post("/:sessionId/answer", userAuthMiddleware.authUser, mockInterviewController.submitMockAnswerController)

/**
 * @route POST /api/mock-interview/:sessionId/finish
 * @description End an in-progress mock interview early and compute score
 * @access private
 */
mockInterviewRouter.post("/:sessionId/finish", userAuthMiddleware.authUser, mockInterviewController.finishMockInterviewController)

module.exports = mockInterviewRouter
