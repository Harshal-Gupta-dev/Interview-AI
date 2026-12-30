const userModel = require("../models/user.model")
const blacklistTokenModel = require("../models/blacklisttoken.model")
const bcrypt = require("bcryptjs")
const jwt = require("jsonwebtoken")

const isCrossOriginProd = process.env.NODE_ENV === "production" || Boolean(process.env.RENDER)

const cookieOptions = {
    httpOnly: true,
    secure: isCrossOriginProd,
    sameSite: isCrossOriginProd ? "none" : "lax",
    maxAge: 24 * 60 * 60 * 1000 // 1 day
}

async function userRegisterController(req, res) {
    try {
        const { username, email, password } = req.body || {}

        if (!username || !email || !password) {
            return res.status(400).json({ message: "Please Enter Username, Email and Password" })
        }

        const isUserAlreadyExist = await userModel
            .findOne({ $or: [{ username }, { email }] })
            .select("_id")
            .lean()

        if (isUserAlreadyExist) {
            return res.status(400).json({ message: "User already Exist with Username or Email-Id" })
        }

        const hash = await bcrypt.hash(password, 10)
        const user = await userModel.create({ username, email, password: hash })

        const token = jwt.sign(
            { id: user._id, username, email },
            process.env.JWT_SECRET,
            { expiresIn: "1d" }
        )

        res.cookie("token", token, cookieOptions)

        return res.status(201).json({
            message: "User Created Successfully",
            user: { id: user._id, username, email }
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

        const user = await userModel
            .findOne({ email })
            .select("_id username email password")
            .lean()

        if (!user) {
            return res.status(400).json({
                message: "User didn't exist with this Email and Password"
            })
        }

        const isPassvalid = await bcrypt.compare(password, user.password)

        if (!isPassvalid) {
            return res.status(400).json({ message: "Password is Incorrect" })
        }

        const token = jwt.sign(
            { id: user._id, username: user.username, email: user.email },
            process.env.JWT_SECRET,
            { expiresIn: "1d" }
        )

        res.cookie("token", token, cookieOptions)

        return res.status(200).json({
            message: "user Successfully LoggedIn",
            user: { id: user._id, username: user.username, email: user.email }
        })
    } catch (error) {
        console.error("Login error:", error.message)
        return res.status(500).json({ message: "Failed to login" })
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
            .select("_id username email")
            .lean()

        if (!user) {
            return res.status(404).json({ message: "User not found" })
        }

        return res.status(200).json({
            message: "user info get successfully",
            user: { id: user._id, username: user.username, email: user.email }
        })
    } catch (error) {
        console.error("GetMe error:", error.message)
        return res.status(500).json({ message: "Failed to fetch user info" })
    }
}

module.exports = {
    userRegisterController,
    userLoginController,
    logoutUserController,
    getmeUserController
}
