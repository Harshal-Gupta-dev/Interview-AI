const zlib = require("zlib")

const COMPRESSIBLE_RE = /^(text\/|application\/(json|javascript|xml|xhtml\+xml)|image\/svg\+xml)/i
const DEFAULT_THRESHOLD_BYTES = 512

function pickEncoding(acceptEncodingHeader = "") {
    const header = String(acceptEncodingHeader).toLowerCase()
    if (header.includes("br")) return "br"
    if (header.includes("gzip")) return "gzip"
    if (header.includes("deflate")) return "deflate"
    return null
}

function compressBuffer(buf, encoding) {
    if (encoding === "br") {
        return zlib.brotliCompressSync(buf, {
            params: {
                [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
            }
        })
    }
    if (encoding === "gzip") {
        return zlib.gzipSync(buf, { level: 6 })
    }
    if (encoding === "deflate") {
        return zlib.deflateSync(buf, { level: 6 })
    }
    return buf
}

/**
 * Zero-dependency HTTP response compression middleware (Brotli / Gzip / Deflate).
 * Compresses JSON/text responses above `threshold` bytes; skips binary payloads (e.g. PDF).
 */
function compressionMiddleware({ threshold = DEFAULT_THRESHOLD_BYTES } = {}) {
    return function compression(req, res, next) {
        if (req.method === "HEAD") return next()

        const encoding = pickEncoding(req.headers["accept-encoding"])
        if (!encoding) return next()

        const originalSend = res.send.bind(res)

        res.send = function compressedSend(body) {
            if (res.headersSent || res.getHeader("Content-Encoding") || body == null) {
                return originalSend(body)
            }

            let buf = null
            if (Buffer.isBuffer(body)) {
                buf = body
            } else if (typeof body === "string") {
                buf = Buffer.from(body, "utf8")
            } else {
                // Object payloads passed directly to res.send; serialize as JSON once
                if (!res.getHeader("Content-Type")) {
                    res.setHeader("Content-Type", "application/json; charset=utf-8")
                }
                buf = Buffer.from(JSON.stringify(body), "utf8")
            }

            const contentType = String(res.getHeader("Content-Type") || "")
            if (buf.length < threshold || !COMPRESSIBLE_RE.test(contentType)) {
                return originalSend(buf)
            }

            const compressed = compressBuffer(buf, encoding)
            // Only send compressed bytes if they are actually smaller
            if (compressed.length >= buf.length) {
                return originalSend(buf)
            }

            res.setHeader("Content-Encoding", encoding)
            res.setHeader("Vary", "Accept-Encoding")
            res.removeHeader("Content-Length")
            return originalSend(compressed)
        }

        return next()
    }
}

module.exports = { compressionMiddleware }
