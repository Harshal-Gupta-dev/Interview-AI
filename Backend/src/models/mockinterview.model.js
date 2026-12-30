const mongoose = require("mongoose")

const evaluationSchema = mongoose.Schema({
    score: {
        type: Number,
        min: 0,
        max: 10,
        required: true
    },
    strengths: [{
        type: String
    }],
    improvements: [{
        type: String
    }],
    sampleAnswer: {
        type: String,
        default: ""
    }
}, { _id: false })

const messageSchema = mongoose.Schema({
    role: {
        type: String,
        enum: ["interviewer", "candidate"],
        required: true
    },
    content: {
        type: String,
        required: true
    },
    questionNumber: {
        type: Number,
        default: null
    },
    evaluation: {
        type: evaluationSchema,
        default: null
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
}, { _id: false })

const mockInterviewSchema = mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "user",
        required: true
    },
    interviewReport: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "interviewReport",
        required: true
    },
    title: {
        type: String,
        required: true
    },
    difficulty: {
        type: String,
        enum: ["easy", "medium", "hard"],
        default: "medium"
    },
    focus: {
        type: String,
        enum: ["mixed", "technical", "behavioral"],
        default: "mixed"
    },
    totalQuestions: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
    },
    answeredCount: {
        type: Number,
        default: 0
    },
    status: {
        type: String,
        enum: ["in_progress", "completed"],
        default: "in_progress"
    },
    messages: [messageSchema],
    overallScore: {
        type: Number,
        min: 0,
        max: 100,
        default: null
    },
    summary: {
        type: String,
        default: ""
    }
}, {
    timestamps: true
})

// Fast lookup for a user's mock sessions under a specific interview report
mockInterviewSchema.index({ user: 1, interviewReport: 1, createdAt: -1 })

const mockInterviewModel = mongoose.model("mockInterview", mockInterviewSchema)

module.exports = mockInterviewModel
