const crypto = require("crypto")
const userModel = require("../models/user.model")
const blacklistTokenModel = require("../models/blacklisttoken.model")
const { verifyGoogleIdToken } = require("../services/googleAuth.service")
const bcrypt = require("bcryptjs")
const jwt = require("jsonwebtoken")

const isCrossOriginProd = process.env.NODE_ENV === "production" || Boolean(process.env.RENDER)

const cookieOptions = {
    httpOnly: true,
    secure: isCrossOriginProd,
    sameSite: isCrossOriginProd ? "none" : "lax",
    maxAge: 24 * 60 * 60 * 1000 // 1 day
}

function serializeUser(user) {
    return {
        id: user._id,
        username: user.username,
        email: user.email,
        avatar: user.avatar || "",
        authProvider: user.authProvider || "local",
    }
}

function issueAuthCookie(res, user) {
    const token = jwt.sign(
        { id: user._id, username: user.username, email: user.email },
        process.env.JWT_SECRET,
        { expiresIn: "1d" }
    )
    res.cookie("token", token, cookieOptions)
}

async function generateUniqueUsername(name, email) {
    const rawBase = (name || email.split("@")[0] || "user")
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 20) || "user"

    let candidate = rawBase
    const exists = await userModel.findOne({ username: candidate }).select("_id").lean()
    if (!exists) return candidate

    for (let i = 0; i < 5; i++) {
        const suffix = crypto.randomBytes(2).toString("hex")
        candidate = `${rawBase}_${suffix}`
        const taken = await userModel.findOne({ username: candidate }).select("_id").lean()
        if (!taken) return candidate
    }
    return `${rawBase}_${Date.now().toString(36)}`
}

async function userRegisterController(req, res) {
    try {
        const { username, email, password } = req.body || {}

        if (!username || !email || !password) {
            return res.status(400).json({ message: "Please Enter Username, Email and Password" })
        }

        const cleanEmail = String(email).toLowerCase().trim()
        const cleanUsername = String(username).trim()

        const isUserAlreadyExist = await userModel
            .findOne({ $or: [{ username: cleanUsername }, { email: cleanEmail }] })
            .select("_id")
            .lean()

        if (isUserAlreadyExist) {
            return res.status(400).json({ message: "User already Exist with Username or Email-Id" })
        }

        const hash = await bcrypt.hash(password, 10)
        const user = await userModel.create({
            username: cleanUsername,
            email: cleanEmail,
            password: hash,
            authProvider: "local",
        })

        issueAuthCookie(res, user)

        return res.status(201).json({
            message: "User Created Successfully",
            user: serializeUser(user),
        })
    } catch (error) {
        console.error("Register error:", error.message)
        return res.status(500).json({ message: "Failed to register user" })
    }
}

async function userLoginController(req, res) {
    try {
        const { email, password } = req.body || {}

        if (!email || !password) {
            return res.status(400).json({ message: "Please Enter Email and Password" })
        }

        const cleanEmail = String(email).toLowerCase().trim()

        const user = await userModel
            .findOne({ email: cleanEmail })
            .select("_id username email password avatar authProvider")
            .lean()

        if (!user) {
            return res.status(400).json({
                message: "User didn't exist with this Email and Password"
            })
        }

        if (!user.password && user.authProvider === "google") {
            return res.status(400).json({
                message: "This account uses Google Sign-In. Please click 'Continue with Google'."
            })
        }

        const isPassvalid = await bcrypt.compare(password, user.password)

        if (!isPassvalid) {
            return res.status(400).json({ message: "Password is Incorrect" })
        }

        issueAuthCookie(res, user)

        return res.status(200).json({
            message: "user Successfully LoggedIn",
            user: serializeUser(user),
        })
    } catch (error) {
        console.error("Login error:", error.message)
        return res.status(500).json({ message: "Failed to login" })
    }
}

async function googleAuthController(req, res) {
    try {
        const credential = req.body?.credential
        const profile = await verifyGoogleIdToken(credential)

        // 1. Existing user already linked with this Google ID
        let user = await userModel
            .findOne({ googleId: profile.googleId })
            .select("_id username email avatar authProvider googleId")

        if (!user) {
            // 2. Existing local account with the same verified email -> link Google ID
            user = await userModel
                .findOne({ email: profile.email })
                .select("_id username email avatar authProvider googleId")

            if (user) {
                user.googleId = profile.googleId
                if (!user.avatar && profile.avatar) {
                    user.avatar = profile.avatar
                }
                await user.save()
            } else {
                // 3. Brand-new user -> create Google account with unique username
                const username = await generateUniqueUsername(profile.name, profile.email)
                user = await userModel.create({
                    username,
                    email: profile.email,
                    googleId: profile.googleId,
                    authProvider: "google",
                    avatar: profile.avatar || "",
                    password: null,
                })
            }
        } else if (profile.avatar && user.avatar !== profile.avatar) {
            user.avatar = profile.avatar
            await user.save()
        }

        issueAuthCookie(res, user)

        return res.status(200).json({
            message: "Google Sign-In Successful",
            user: serializeUser(user),
        })
    } catch (error) {
        const status = error.statusCode || 500
        console.error("Google auth error:", error.message)
        return res.status(status).json({
            message: status >= 400 && status < 500
                ? error.message
                : status === 503
                    ? error.message
                    : "Failed to authenticate with Google",
        })
    }
}

async function logoutUserController(req, res) {
    try {
        const token = req.cookies?.token
        if (token) {
            await blacklistTokenModel.updateOne(
                { token },
                { $setOnInsert: { token } },
                { upsert: true }
            )
        }
        res.clearCookie("token", {
            httpOnly: cookieOptions.httpOnly,
            secure: cookieOptions.secure,
            sameSite: cookieOptions.sameSite,
        })

        return res.status(200).json({ message: "User succesfully Loggedout" })
    } catch (error) {
        console.error("Logout error:", error.message)
        return res.status(500).json({ message: "Failed to logout" })
    }
}

async function getmeUserController(req, res) {
    try {
        const user = await userModel
            .findById(req.user.id)
            .select("_id username email avatar authProvider")
            .lean()

        if (!user) {
            return res.status(404).json({ message: "User not found" })
        }

        return res.status(200).json({
            message: "user info get successfully",
            user: serializeUser(user),
        })
    } catch (error) {
        console.error("GetMe error:", error.message)
        return res.status(500).json({ message: "Failed to fetch user info" })
    }
}

module.exports = {
    userRegisterController,
    userLoginController,
    googleAuthController,
    logoutUserController,
    getmeUserController,
}
