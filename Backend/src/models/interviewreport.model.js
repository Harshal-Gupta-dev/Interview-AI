const mongoose = require("mongoose")


const techinalQuestionSchema = mongoose.Schema({
    question: {
        type: String,
        required: [true, "Question is required"]
    },
    intention: {
        type: String,
        required: [true, "Intention is required"]
    },
    answer: {
        type: String,
        required: [true, "Answer is required"]
    }
}, {
    _id: false
})

const behavioralQuestionSchema = mongoose.Schema({
    question: {
        type: String,
        required: [true, "Question is required"]
    },
    intention: {
        type: String,
        required: [true, "Intention is required"]
    },
    answer: {
        type: String,
        required: [true, "Answer is required"]
    }
}, {
    _id: false
})



const skillGapSchema = mongoose.Schema({
    skill: {
        type: String,
        required: [true, "skill is required"]
    },
    severity: {
        type: String,
        enum: ["low", "medium", "high", "hard",
            "Low", "Medium", "High", "Hard",
            "Minor", "minor", "Moderate", "moderate", "Critical", "critical"],
        required: [true, "Severity is required"]
    },
}, {
    _id: false
})


const preparationPlanSchema = mongoose.Schema({
    day: {
        type: String,
        required: [true, "Day is required"]
    },
    focus: {
        type: String,
        required: [true, "Focus is required"]
    },
    tasks: [{
        type: String,
        required: [true, "task is required"]
    }]
})

const interviewReportSchema = mongoose.Schema({
    jobDescription: {
        type: String,
        required: [true, "job Descriptionn is required"]
    },
    resume: {
        type: String,
    },
    selfDescription: {
        type: String,
    },
    inputHash: {
        type: String,
        default: null
    },
    matchScore: {
        type: Number,
        min: 0,
        max: 100
    },

    technicalQuestion: [techinalQuestionSchema],
    behavioralQuestion: [behavioralQuestionSchema],
    skillGaps: [skillGapSchema],
    preparationPlan: [preparationPlanSchema],
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "user"
    },
    title:{
        type:String,
        required:[true,"Title is required"]
    }

}, {
    timestamps: true
})

// Compound index for fast user history listing sorted by newest first
interviewReportSchema.index({ user: 1, createdAt: -1 })
// Sparse compound index for Phase 3 SHA-256 content-hash deduplication cache
interviewReportSchema.index({ user: 1, inputHash: 1 }, { sparse: true })

const interviewReportModel = mongoose.model("interviewReport", interviewReportSchema)

module.exports = interviewReportModel