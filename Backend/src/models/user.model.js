const mongoose = require("mongoose")

const userModelSchema = mongoose.Schema({
    username: {
        type: String,
        unique: [true, "Username already Exist"],
        required: true,
        trim: true,
    },
    email: {
        type: String,
        unique: [true, "Email already Exist"],
        required: true,
        lowercase: true,
        trim: true,
    },
    password: {
        type: String,
        required: function () {
            return this.authProvider !== "google"
        },
        default: null,
    },
    googleId: {
        type: String,
        default: null,
    },
    authProvider: {
        type: String,
        enum: ["local", "google"],
        default: "local",
    },
    avatar: {
        type: String,
        default: "",
    },
}, {
    timestamps: true,
})

// Sparse unique index so multiple local users can have googleId: null
userModelSchema.index({ googleId: 1 }, { unique: true, sparse: true })

const userModel = mongoose.model("user", userModelSchema)

module.exports = userModel
