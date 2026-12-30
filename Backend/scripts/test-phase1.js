/**
 * Phase 1 reliability & bug-fix test suite (runs offline with Node's built-in assert).
 * Verifies:
 *  - Missing report returns clean 404 (no double-send crash)
 *  - Invalid ObjectId returns 400
 *  - PDF endpoint enforces report ownership (user: req.user.id)
 *  - Report creation validates jobDescription, resume/selfDescription, and PDF MIME type
 *  - Self-description-only submission works without crashing on req.file.buffer
 *  - Deleted user on /get-me returns 404
 *  - Mongoose model ref matches registered "user" model
 */

const assert = require("assert");
const http = require("http");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-phase1";

const aiService = require("../src/services/ai.service");
const userModel = require("../src/models/user.model");
const blacklistTokenModel = require("../src/models/blacklisttoken.model");
const interviewReportModel = require("../src/models/interviewreport.model");

function reqJson({ port, method = "GET", path, cookie, body, headers = {} }) {
    return new Promise((resolve, reject) => {
        const reqHeaders = { ...headers };
        if (cookie) reqHeaders.Cookie = cookie;
        let payload = null;
        if (body !== undefined && !Buffer.isBuffer(body)) {
            payload = JSON.stringify(body);
            reqHeaders["Content-Type"] = "application/json";
            reqHeaders["Content-Length"] = Buffer.byteLength(payload);
        } else if (Buffer.isBuffer(body)) {
            payload = body;
            reqHeaders["Content-Length"] = body.length;
        }
        const req = http.request({ hostname: "127.0.0.1", port, path, method, headers: reqHeaders }, (res) => {
            const chunks = [];
            res.on("data", (c) => chunks.push(c));
            res.on("end", () => {
                const raw = Buffer.concat(chunks).toString("utf8");
                let json = null;
                try { json = JSON.parse(raw); } catch { /* non-json */ }
                resolve({ status: res.statusCode, json, raw, headers: res.headers });
            });
        });
        req.on("error", reject);
        if (payload) req.write(payload);
        req.end();
    });
}

function buildMultipart(fields = {}, file = null) {
    const boundary = "----Phase1TestBoundary";
    const parts = [];
    for (const [name, value] of Object.entries(fields)) {
        parts.push(Buffer.from(
            `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`
        ));
    }
    if (file) {
        parts.push(Buffer.from(
            `--${boundary}\r\nContent-Disposition: form-data; name="${file.field}"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`
        ));
        parts.push(Buffer.from(file.content));
        parts.push(Buffer.from("\r\n"));
    }
    parts.push(Buffer.from(`--${boundary}--\r\n`));
    return {
        body: Buffer.concat(parts),
        contentType: `multipart/form-data; boundary=${boundary}`,
    };
}

function makeChain(val) {
    const c = {
        sort: () => c,
        select: () => c,
        lean: () => c,
        skip: () => c,
        limit: () => c,
        then: (res, rej) => Promise.resolve(val).then(res, rej),
    };
    return c;
}

async function main() {
    // 1. Check Mongoose schema ref fix
    const userRef = interviewReportModel.schema.path("user").options.ref;
    assert.strictEqual(userRef, "user", `Expected ref "user", got "${userRef}"`);

    const userA = new mongoose.Types.ObjectId();
    const userB = new mongoose.Types.ObjectId();
    const reportBId = new mongoose.Types.ObjectId();
    const missingId = new mongoose.Types.ObjectId();

    const reports = [
        {
            _id: reportBId,
            user: userB,
            title: "User B Report",
            jobDescription: "JD",
            resume: "Resume",
            selfDescription: "Self",
        },
    ];

    // Stub AI & DB calls
    aiService.generateInterviewReport = async () => ({
        title: "Generated Mock Report",
        matchScore: 88,
        technicalQuestion: [],
        behavioralQuestion: [],
        skillGaps: [],
        preparationPlan: [],
    });
    aiService.generateResumePdf = async () => Buffer.from("%PDF-1.4 mock");

    blacklistTokenModel.findOne = () => makeChain(null);
    userModel.findById = (id) => makeChain(String(id) === String(userA) ? { _id: userA, username: "alice", email: "a@test.com" } : null);
    interviewReportModel.findOne = (filter = {}) => {
        const found = reports.find((r) =>
            (!filter._id || String(r._id) === String(filter._id)) &&
            (!filter.user || String(r.user) === String(filter.user))
        ) || null;
        return makeChain(found);
    };
    interviewReportModel.create = async (doc) => ({ _id: new mongoose.Types.ObjectId(), ...doc });

    const tokenA = jwt.sign({ id: userA.toString(), username: "alice", email: "a@test.com" }, process.env.JWT_SECRET);
    const tokenGhost = jwt.sign({ id: new mongoose.Types.ObjectId().toString(), username: "ghost", email: "g@test.com" }, process.env.JWT_SECRET);

    const app = require("../src/app");
    const server = await new Promise((resolve) => {
        const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const { port } = server.address();

    let passed = 0;
    const test = async (name, fn) => {
        await fn();
        passed++;
        console.log(`PASS: ${name}`);
    };

    try {
        await test("Missing report returns 404 without double-send crash", async () => {
            const res = await reqJson({ port, path: `/api/interview/report/${missingId}`, cookie: `token=${tokenA}` });
            assert.strictEqual(res.status, 404);
        });

        await test("Invalid report ObjectId returns 400", async () => {
            const res = await reqJson({ port, path: "/api/interview/report/not-an-id", cookie: `token=${tokenA}` });
            assert.strictEqual(res.status, 400);
        });

        await test("PDF generation blocks access to another user's report (404)", async () => {
            const res = await reqJson({ port, method: "POST", path: `/api/interview/resume/pdf/${reportBId}`, cookie: `token=${tokenA}` });
            assert.strictEqual(res.status, 404);
        });

        await test("PDF generation validates ObjectId (400)", async () => {
            const res = await reqJson({ port, method: "POST", path: "/api/interview/resume/pdf/bad-id", cookie: `token=${tokenA}` });
            assert.strictEqual(res.status, 400);
        });

        await test("Report creation rejects missing jobDescription (400)", async () => {
            const mp = buildMultipart({ selfDescription: "Fullstack dev" });
            const res = await reqJson({ port, method: "POST", path: "/api/interview/", cookie: `token=${tokenA}`, body: mp.body, headers: { "Content-Type": mp.contentType } });
            assert.strictEqual(res.status, 400);
        });

        await test("Report creation rejects missing resume & selfDescription (400)", async () => {
            const mp = buildMultipart({ jobDescription: "Node engineer" });
            const res = await reqJson({ port, method: "POST", path: "/api/interview/", cookie: `token=${tokenA}`, body: mp.body, headers: { "Content-Type": mp.contentType } });
            assert.strictEqual(res.status, 400);
        });

        await test("Report creation rejects non-PDF upload (400)", async () => {
            const mp = buildMultipart(
                { jobDescription: "Node engineer" },
                { field: "resume", filename: "resume.docx", contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", content: "fake" }
            );
            const res = await reqJson({ port, method: "POST", path: "/api/interview/", cookie: `token=${tokenA}`, body: mp.body, headers: { "Content-Type": mp.contentType } });
            assert.strictEqual(res.status, 400);
        });

        await test("Report creation succeeds with selfDescription only (201)", async () => {
            const mp = buildMultipart({ jobDescription: "Node engineer", selfDescription: "5 yrs backend exp" });
            const res = await reqJson({ port, method: "POST", path: "/api/interview/", cookie: `token=${tokenA}`, body: mp.body, headers: { "Content-Type": mp.contentType } });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.interviewReport.title, "Generated Mock Report");
        });

        await test("Get-me returns 404 when user no longer exists", async () => {
            const res = await reqJson({ port, path: "/api/auth/get-me", cookie: `token=${tokenGhost}` });
            assert.strictEqual(res.status, 404);
        });

        console.log(`\nALL ${passed} PHASE 1 TESTS PASSED.`);
    } finally {
        await new Promise((r) => server.close(r));
    }
}

main().catch((err) => {
    console.error("TEST FAILED:", err);
    process.exit(1);
});
