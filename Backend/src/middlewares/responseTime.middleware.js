/**
 * High-resolution request timing middleware.
 * Emits `X-Response-Time: <ms>` header using monotonic hrtime.bigint().
 */
function responseTimeMiddleware(req, res, next) {
    const startNs = process.hrtime.bigint()

    const originalWriteHead = res.writeHead
    res.writeHead = function timedWriteHead(...args) {
        if (!res.headersSent) {
            const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6
            res.setHeader("X-Response-Time", `${durationMs.toFixed(2)}ms`)
        }
        return originalWriteHead.apply(this, args)
    }

    next()
}

module.exports = { responseTimeMiddleware }
