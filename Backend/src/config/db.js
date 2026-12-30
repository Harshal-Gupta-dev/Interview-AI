const mongoose = require("mongoose")

async function connectToDB() {
    try {
        await mongoose.connect(process.env.MONGO_URI, {
            maxPoolSize: 20,
            minPoolSize: 2,
            serverSelectionTimeoutMS: 5000,
            socketTimeoutMS: 45000,
            maxIdleTimeMS: 30000,
        })
        console.log("connected to database")
    } catch (error) {
        console.error("Database connection failed:", error.message)
        throw error
    }
}

module.exports = connectToDB
