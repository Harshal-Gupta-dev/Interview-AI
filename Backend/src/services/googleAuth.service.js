const crypto = require("crypto")

const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs"
const VALID_ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"])
const DEFAULT_CACHE_TTL_MS = 60 * 60 * 1000 // 1 hour

let jwksCache = {
    keysByKid: new Map(),
    expiresAt: 0,
}

function base64UrlDecode(segment) {
    const padded = segment.replace(/-/g, "+").replace(/_/g, "/")
    const padLen = (4 - (padded.length % 4)) % 4
    return Buffer.from(padded + "=".repeat(padLen), "base64")
}

function parseJsonSegment(segment, label) {
    try {
        return JSON.parse(base64UrlDecode(segment).toString("utf8"))
    } catch {
        const err = new Error(`Malformed Google ID token ${label}`)
        err.statusCode = 401
        throw err
    }
}

function parseMaxAgeMs(cacheControl = "") {
    const match = String(cacheControl).match(/max-age=(\d+)/i)
    if (!match) return DEFAULT_CACHE_TTL_MS
    const seconds = Number.parseInt(match[1], 10)
    if (!Number.isFinite(seconds) || seconds <= 0) return DEFAULT_CACHE_TTL_MS
    return seconds * 1000
}

async function fetchGoogleJwks(forceRefresh = false) {
    const now = Date.now()
    if (!forceRefresh && jwksCache.keysByKid.size > 0 && now < jwksCache.expiresAt) {
        return jwksCache.keysByKid
    }

    const res = await fetch(GOOGLE_JWKS_URL)
    if (!res.ok) {
        const err = new Error("Unable to fetch Google public keys for verification")
        err.statusCode = 503
        throw err
    }

    const data = await res.json()
    const keysByKid = new Map()
    for (const jwk of data?.keys || []) {
        if (jwk?.kid && jwk?.kty === "RSA") {
            const keyObj = crypto.createPublicKey({ key: jwk, format: "jwk" })
            keysByKid.set(jwk.kid, keyObj)
        }
    }

    if (keysByKid.size === 0) {
        const err = new Error("Google JWKS returned no valid signing keys")
        err.statusCode = 503
        throw err
    }

    jwksCache = {
        keysByKid,
        expiresAt: now + parseMaxAgeMs(res.headers.get("cache-control")),
    }
    return keysByKid
}

/**
 * Cryptographically verifies a Google Identity Services RS256 ID token.
 * Checks algorithm, key ID (JWKS), signature, issuer, audience, expiry, and email_verified.
 * Supports dependency injection (`getKeyFn`, `clientId`, `nowSec`) for deterministic tests.
 */
async function verifyGoogleIdToken(idToken, options = {}) {
    const clientId = options.clientId ?? process.env.GOOGLE_CLIENT_ID
    if (!clientId) {
        const err = new Error("Google OAuth is not configured on the server (missing GOOGLE_CLIENT_ID)")
        err.statusCode = 503
        throw err
    }

    if (!idToken || typeof idToken !== "string") {
        const err = new Error("Google credential token is required")
        err.statusCode = 400
        throw err
    }

    const parts = idToken.split(".")
    if (parts.length !== 3) {
        const err = new Error("Invalid Google ID token format")
        err.statusCode = 401
        throw err
    }

    const [encodedHeader, encodedPayload, encodedSignature] = parts
    const header = parseJsonSegment(encodedHeader, "header")
    const payload = parseJsonSegment(encodedPayload, "payload")

    // Prevent algorithm confusion attacks (e.g. alg: "none" or HS256)
    if (header.alg !== "RS256" || !header.kid) {
        const err = new Error("Unsupported Google ID token algorithm or missing key ID")
        err.statusCode = 401
        throw err
    }

    let publicKey = null
    if (typeof options.getKeyFn === "function") {
        publicKey = await options.getKeyFn(header.kid)
    } else {
        let keys = await fetchGoogleJwks(false)
        publicKey = keys.get(header.kid)
        // Refresh once in case Google rotated signing keys
        if (!publicKey) {
            keys = await fetchGoogleJwks(true)
            publicKey = keys.get(header.kid)
        }
    }

    if (!publicKey) {
        const err = new Error("Google signing key not found for token")
        err.statusCode = 401
        throw err
    }

    const signingInput = Buffer.from(`${encodedHeader}.${encodedPayload}`, "utf8")
    const signatureBuf = base64UrlDecode(encodedSignature)
    const isValidSig = crypto.createVerify("RSA-SHA256").update(signingInput).verify(publicKey, signatureBuf)
    if (!isValidSig) {
        const err = new Error("Invalid Google ID token signature")
        err.statusCode = 401
        throw err
    }

    const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000)
    if (!VALID_ISSUERS.has(payload.iss)) {
        const err = new Error("Invalid Google ID token issuer")
        err.statusCode = 401
        throw err
    }
    if (payload.aud !== clientId) {
        const err = new Error("Google ID token audience mismatch")
        err.statusCode = 401
        throw err
    }
    if (typeof payload.exp !== "number" || payload.exp <= nowSec) {
        const err = new Error("Google ID token has expired")
        err.statusCode = 401
        throw err
    }
    if (typeof payload.nbf === "number" && payload.nbf > nowSec + 60) {
        const err = new Error("Google ID token is not yet valid")
        err.statusCode = 401
        throw err
    }
    if (!payload.sub || !payload.email) {
        const err = new Error("Google ID token missing required profile claims")
        err.statusCode = 401
        throw err
    }
    if (payload.email_verified !== true) {
        const err = new Error("Google email address is not verified")
        err.statusCode = 401
        throw err
    }

    return {
        googleId: String(payload.sub),
        email: String(payload.email).toLowerCase().trim(),
        name: String(payload.name || "").trim(),
        avatar: String(payload.picture || "").trim(),
    }
}

module.exports = {
    verifyGoogleIdToken,
}
