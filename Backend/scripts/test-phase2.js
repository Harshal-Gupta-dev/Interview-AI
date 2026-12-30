/**
 * Phase 2 verification test suite (runs offline with Node's built-in assert).
 * Verifies DB indexes/TTL, lean/projections, pagination, Brotli/Gzip compression,
 * Cache-Control, X-Response-Time, /health, and binary PDF pass-through.
 */

const assert = require("assert");
const http = require("http");
const zlib = require("zlib");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-phase2";

const aiService = require("../src/services/ai.service");
const userModel = require("../src/models/user.model");
const blacklistTokenModel = require("../src/models/blacklisttoken.model");
const interviewReportModel = require("../src/models/interviewreport.model");

function sendReq({ port, method = "GET", path, cookie, headers = {} }) {
    return new Promise((resolve, reject) => {
        const reqHeaders = { ...headers };
        if (cookie) reqHeaders.Cookie = cookie;
        const req = http.request({ hostname: "127.0.0.1", port, path, method, headers: reqHeaders }, (res) => {
            const chunks = [];
            res.on("data", (c) => chunks.push(c));
            res.on("end", () => {
                const rawBuf = Buffer.concat(chunks);
                const enc = res.headers["content-encoding"];
                let decodedBuf = rawBuf;
                if (enc === "br") decodedBuf = zlib.brotliDecompressSync(rawBuf);
                else if (enc === "gzip") decodedBuf = zlib.gunzipSync(rawBuf);
                else if (enc === "deflate") decodedBuf = zlib.inflateSync(rawBuf);

                let json = null;
                try { json = JSON.parse(decodedBuf.toString("utf8")); } catch { /* binary/text */ }
                resolve({ status: res.statusCode, headers: res.headers, rawBuf, decodedBuf, json });
            });
        });
        req.on("error", reject);
        req.end();
    });
}

function makeChain(val, tracker = {}) {
    const c = {
        _skip: 0,
        _limit: null,
        _proj: null,
        sort: () => c,
        skip: (n) => { c._skip = n; tracker.skip = n; return c; },
        limit: (n) => { c._limit = n; tracker.limit = n; return c; },
        select: (p) => { c._proj = p; tracker.select = p; return c; },
        lean: () => { tracker.lean = true; return c; },
        then: (res, rej) => Promise.resolve(val).then((v) => {
            if (Array.isArray(v)) {
                const end = c._limit != null ? c._skip + c._limit : undefined;
                v = v.slice(c._skip, end);
            }
            if (c._proj && v) {
                const projectOne = (doc) => {
                    const obj = { ...doc };
                    const tokens = String(c._proj).trim().split(/\s+/).filter(Boolean);
                    const excl = tokens.every((t) => t.startsWith("-"));
                    if (excl) {
                        tokens.forEach((t) => delete obj[t.slice(1)]);
                        return obj;
                    }
                    const out = { _id: obj._id };
                    tokens.forEach((t) => { if (!t.startsWith("-") && obj[t] !== undefined) out[t] = obj[t]; });
                    return out;
                };
                v = Array.isArray(v) ? v.map(projectOne) : projectOne(v);
            }
            return v;
        }).then(res, rej),
    };
    return c;
}

async function main() {
    let passed = 0;
    const test = async (name, fn) => {
        await fn();
        passed++;
        console.log(`PASS: ${name}`);
    };

    // 1. Verify schema indexes
    await test("InterviewReport defines compound {user, createdAt} and sparse {user, inputHash} indexes", () => {
        const idxs = interviewReportModel.schema.indexes();
        const hasUserCreated = idxs.some(([spec]) => spec.user === 1 && spec.createdAt === -1);
        const hasUserHash = idxs.some(([spec, opts]) => spec.user === 1 && spec.inputHash === 1 && opts?.sparse === true);
        assert.ok(hasUserCreated, "Missing { user: 1, createdAt: -1 } index");
        assert.ok(hasUserHash, "Missing sparse { user: 1, inputHash: 1 } index");
    });

    await test("BlacklistToken defines unique token index and 24h TTL index", () => {
        const idxs = blacklistTokenModel.schema.indexes();
        const hasTokenUnique = idxs.some(([spec, opts]) => spec.token === 1 && opts?.unique === true);
        const hasTtl = idxs.some(([spec, opts]) => spec.createdAt === 1 && opts?.expireAfterSeconds === 86400);
        assert.ok(hasTokenUnique, "Missing unique { token: 1 } index");
        assert.ok(hasTtl, "Missing TTL { createdAt: 1, expireAfterSeconds: 86400 } index");
    });

    // Stub DB & AI
    const userId = new mongoose.Types.ObjectId();
    const reports = Array.from({ length: 20 }, (_, i) => ({
        _id: new mongoose.Types.ObjectId(),
        user: userId,
        title: `Blueprint #${i + 1}`,
        matchScore: 80 + (i % 15),
        createdAt: new Date(Date.now() - i * 60000),
        resume: "LONG_RESUME_TEXT ".repeat(80),
        jobDescription: "LONG_JD_TEXT ".repeat(80),
        selfDescription: "LONG_SELF_DESC ".repeat(30),
        technicalQuestion: Array.from({ length: 5 }, (_, q) => ({
            question: `Tech question ${q} about scaling systems and latency budgets`,
            intention: "Check architecture depth and trade-offs",
            answer: "Discuss indexing, caching, compression, pooling, and measurement."
        })),
        behavioralQuestion: [],
        skillGaps: [],
        preparationPlan: [],
        __v: 0
    }));

    const userTracker = {};
    const authTracker = {};
    const listTracker = {};
    const pdfTracker = {};

    blacklistTokenModel.findOne = () => makeChain(null, authTracker);
    userModel.findById = () => makeChain({ _id: userId, username: "alice", email: "a@test.com", password: "SECRET_HASH" }, userTracker);
    interviewReportModel.find = () => makeChain(reports, listTracker);
    interviewReportModel.countDocuments = () => Promise.resolve(reports.length);
    interviewReportModel.findOne = (filter = {}) => {
        const match = reports.find((r) => String(r._id) === String(filter._id) && String(r.user) === String(filter.user)) || null;
        return makeChain(match, pdfTracker);
    };
    aiService.generateResumePdf = async () => Buffer.from("%PDF-1.4 " + "0".repeat(2000));

    const token = jwt.sign({ id: userId.toString(), username: "alice", email: "a@test.com" }, process.env.JWT_SECRET);
    const cookie = `token=${token}`;

    const app = require("../src/app");
    const server = await new Promise((resolve) => {
        const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const { port } = server.address();

    try {
        await test("GET /health returns degraded 503 when disconnected, no x-powered-by, timing header", async () => {
            const res = await sendReq({ port, path: "/health" });
            assert.strictEqual(res.status, 503);
            assert.strictEqual(res.json.status, "degraded");
            assert.strictEqual(res.headers["x-powered-by"], undefined);
            assert.ok(res.headers["x-response-time"]?.endsWith("ms"));
            assert.strictEqual(res.headers["cache-control"], "no-store");
        });

        await test("GET /api/auth/get-me uses projection (no password), lean, and Cache-Control: no-store", async () => {
            const res = await sendReq({ port, path: "/api/auth/get-me", cookie });
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.headers["cache-control"], "no-store");
            assert.strictEqual(authTracker.lean, true);
            assert.strictEqual(authTracker.select, "_id");
            assert.strictEqual(userTracker.lean, true);
            assert.strictEqual(userTracker.select, "_id username email");
        });

        await test("GET /api/interview/ paginates (default 12), uses positive projection + lean + Brotli", async () => {
            const res = await sendReq({ port, path: "/api/interview/", cookie, headers: { "Accept-Encoding": "br, gzip" } });
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.json.interviewReport.length, 12);
            assert.deepStrictEqual(res.json.pagination, { page: 1, limit: 12, total: 20, totalPages: 2, hasMore: true });
            assert.strictEqual(listTracker.lean, true);
            assert.strictEqual(listTracker.select, "_id title matchScore createdAt");
            assert.strictEqual(res.headers["content-encoding"], "br");
            assert.ok(res.rawBuf.length < res.decodedBuf.length, "Expected Brotli wire bytes < raw bytes");
            assert.ok(res.headers["cache-control"].includes("private"));
        });

        await test("GET /api/interview/?page=2&limit=5 paginates correctly and caps limit=999 at 50", async () => {
            const r1 = await sendReq({ port, path: "/api/interview/?page=2&limit=5", cookie });
            assert.strictEqual(r1.json.interviewReport.length, 5);
            assert.strictEqual(r1.json.pagination.page, 2);
            assert.strictEqual(r1.json.pagination.totalPages, 4);

            const r2 = await sendReq({ port, path: "/api/interview/?limit=999", cookie });
            assert.strictEqual(r2.json.pagination.limit, 50);
        });

        await test("GET /api/interview/report/:id strips raw source blobs and supports Gzip", async () => {
            const res = await sendReq({
                port,
                path: `/api/interview/report/${reports[0]._id}`,
                cookie,
                headers: { "Accept-Encoding": "gzip" }
            });
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.json.interviewReport.resume, undefined);
            assert.strictEqual(res.json.interviewReport.jobDescription, undefined);
            assert.strictEqual(res.json.interviewReport.selfDescription, undefined);
            assert.strictEqual(res.headers["content-encoding"], "gzip");
            assert.ok(res.headers["cache-control"].includes("max-age=300"));
        });

        await test("POST /api/interview/resume/pdf/:id skips compression on binary PDF", async () => {
            const res = await sendReq({
                port,
                method: "POST",
                path: `/api/interview/resume/pdf/${reports[0]._id}`,
                cookie,
                headers: { "Accept-Encoding": "br, gzip" }
            });
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.headers["content-type"], "application/pdf");
            assert.strictEqual(res.headers["content-encoding"], undefined);
            assert.strictEqual(pdfTracker.select, "resume selfDescription jobDescription");
            assert.strictEqual(pdfTracker.lean, true);
        });

        console.log(`\nALL ${passed} PHASE 2 TESTS PASSED.`);
    } finally {
        await new Promise((r) => server.close(r));
    }
}

main().catch((err) => {
    console.error("PHASE 2 TEST FAILED:", err);
    process.exit(1);
});
