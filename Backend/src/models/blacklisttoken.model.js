const mongoose = require("mongoose")

const blacklistModelSchema = mongoose.Schema({
    token: {
        type: String,
        required: true
    }
}, {
    timestamps: true
})

// Fast O(log n) lookup per authenticated request + prevent duplicate entries
blacklistModelSchema.index({ token: 1 }, { unique: true })
// TTL index matching JWT 1d expiry so MongoDB automatically purges stale tokens
blacklistModelSchema.index({ createdAt: 1 }, { expireAfterSeconds: 86400 })

const blacklistTokenModel = mongoose.model("BlacklistToken", blacklistModelSchema)

module.exports = blacklistTokenModel
