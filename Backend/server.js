const dotenv = require("dotenv")
dotenv.config()
const mongoose = require("mongoose")
const connectToDB = require("./src/config/db")
const app = require("./src/app")

const PORT = process.env.PORT || 3000

async function startServer() {
    await connectToDB()

    const server = app.listen(PORT, () => {
        console.log(`Server is running and listening on port ${PORT}`)
    })

    const shutdown = (signal) => {
        console.log(`${signal} received: shutting down gracefully`)
        server.close(async () => {
            try {
                await mongoose.disconnect()
                console.log("Database disconnected cleanly")
                process.exit(0)
            } catch (err) {
                console.error("Error during shutdown:", err.message)
                process.exit(1)
            }
        })
        setTimeout(() => process.exit(1), 10000).unref()
    }

    process.on("SIGTERM", () => shutdown("SIGTERM"))
    process.on("SIGINT", () => shutdown("SIGINT"))
}

startServer().catch((err) => {
    console.error("Failed to start server:", err.message)
    process.exit(1)
})
