const express = require("express")
const cors = require("cors")
const cookieParser = require("cookie-parser")
const mongoose = require("mongoose")
const { responseTimeMiddleware } = require("./middlewares/responseTime.middleware")
const { compressionMiddleware } = require("./middlewares/compression.middleware")

const app = express()
app.disable("x-powered-by")

app.use(responseTimeMiddleware)
app.use(compressionMiddleware({ threshold: 512 }))
app.use(express.json({ limit: "256kb" }))
app.use(express.urlencoded({ extended: true, limit: "256kb" }))
app.use(cookieParser())

const allowedOrigins = [
    "http://localhost:5173",
    "http://localhost:5174",
    "https://interview-ai-dusky-mu.vercel.app",
]

app.use(cors({
    origin: function (origin, callback) {
        if (!origin) return callback(null, true)
        if (allowedOrigins.includes(origin)) {
            return callback(null, true)
        }
        return callback(new Error("Not allowed by CORS"))
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "Accept"],
    exposedHeaders: ["X-Response-Time"]
}))

const DB_STATES = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting",
}

app.get("/health", (req, res) => {
    const readyState = mongoose.connection.readyState
    const isHealthy = readyState === 1
    res.set("Cache-Control", "no-store")
    return res.status(isHealthy ? 200 : 503).json({
        status: isHealthy ? "ok" : "degraded",
        db: DB_STATES[readyState] || "unknown",
        uptimeSec: Math.round(process.uptime()),
        memoryMb: Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1)),
        timestamp: new Date().toISOString(),
    })
})

const userAuth = require("./routes/auth.routes")
const interviewRouter = require("./routes/interview.routes")
const mockInterviewRouter = require("./routes/mockinterview.routes")

app.use('/api/auth', (req, res, next) => {
    res.set("Cache-Control", "no-store")
    next()
}, userAuth)
app.use("/api/interview", interviewRouter)
app.use("/api/mock-interview", (req, res, next) => {
    res.set("Cache-Control", "no-store")
    next()
}, mockInterviewRouter)

module.exports = app
