/**
 * Mock Interview Chat Mode verification test suite (offline, Node assert).
 * Verifies full lifecycle: schema index, ownership, validation, start, multi-turn
 * evaluation, auto-completion scoring, early finish, list, and fetch.
 */

const assert = require("assert");
const http = require("http");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-mock";

const aiService = require("../src/services/ai.service");
const blacklistTokenModel = require("../src/models/blacklisttoken.model");
const interviewReportModel = require("../src/models/interviewreport.model");
const mockInterviewModel = require("../src/models/mockinterview.model");

function sendReq({ port, method = "GET", path, cookie, body }) {
    return new Promise((resolve, reject) => {
        const headers = {};
        if (cookie) headers.Cookie = cookie;
        let payload = null;
        if (body !== undefined) {
            payload = JSON.stringify(body);
            headers["Content-Type"] = "application/json";
            headers["Content-Length"] = Buffer.byteLength(payload);
        }
        const req = http.request({ hostname: "127.0.0.1", port, path, method, headers }, (res) => {
            const chunks = [];
            res.on("data", (c) => chunks.push(c));
            res.on("end", () => {
                const raw = Buffer.concat(chunks).toString("utf8");
                let json = null;
                try { json = JSON.parse(raw); } catch { /* ignore */ }
                resolve({ status: res.statusCode, headers: res.headers, json, raw });
            });
        });
        req.on("error", reject);
        if (payload) req.write(payload);
        req.end();
    });
}

function makeChain(val) {
    const c = {
        sort: () => c,
        limit: () => c,
        select: () => c,
        lean: () => c,
        then: (res, rej) => Promise.resolve(val).then(res, rej),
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

    await test("MockInterview schema defines { user, interviewReport, createdAt } index", () => {
        const idxs = mockInterviewModel.schema.indexes();
        const ok = idxs.some(([spec]) => spec.user === 1 && spec.interviewReport === 1 && spec.createdAt === -1);
        assert.ok(ok, "Missing compound index on mockInterview");
    });

    const userA = new mongoose.Types.ObjectId();
    const userB = new mongoose.Types.ObjectId();
    const reportA = {
        _id: new mongoose.Types.ObjectId(),
        user: userA,
        title: "Senior Backend Engineer",
        jobDescription: "Node.js, MongoDB, caching, API latency",
        skillGaps: [{ skill: "Redis caching", severity: "High" }],
        technicalQuestion: [{ question: "Explain cache invalidation strategies." }],
        behavioralQuestion: [{ question: "Tell me about an outage you resolved." }],
    };

    const sessionsStore = [];

    // Stub AI responses deterministically
    let evalCall = 0;
    aiService.startMockInterview = async () => ({
        greeting: "Welcome to your mock interview!",
        firstQuestion: "How do you prevent cache stampedes in a high-traffic API?",
    });
    aiService.evaluateMockAnswer = async ({ isLastQuestion }) => {
        evalCall++;
        if (!isLastQuestion) {
            return {
                score: 7,
                strengths: ["Mentioned TTL and locking"],
                improvements: ["Discuss request coalescing"],
                sampleAnswer: "Use TTL jitter, distributed locks, and stale-while-revalidate.",
                nextQuestion: "Tell me about a tough production outage you debugged.",
                closingSummary: "",
            };
        }
        return {
            score: 9,
            strengths: ["Clear timeline and root cause"],
            improvements: ["Quantify MTTR improvement"],
            sampleAnswer: "State the impact, mitigation steps, root cause, and prevention action.",
            nextQuestion: "",
            closingSummary: "Strong overall readiness for backend interviews.",
        };
    };

    // Stub DB
    blacklistTokenModel.findOne = () => makeChain(null);
    interviewReportModel.findOne = (filter = {}) => {
        const found = String(filter._id) === String(reportA._id) && String(filter.user) === String(reportA.user)
            ? reportA
            : null;
        return makeChain(found);
    };
    mockInterviewModel.create = async (doc) => {
        const record = {
            _id: new mongoose.Types.ObjectId(),
            ...doc,
            messages: [...doc.messages],
            createdAt: new Date(),
            updatedAt: new Date(),
            async save() {
                this.updatedAt = new Date();
                return this;
            },
        };
        sessionsStore.push(record);
        return record;
    };
    mockInterviewModel.find = (filter = {}) => {
        const list = sessionsStore.filter(
            (s) => String(s.user) === String(filter.user) && String(s.interviewReport) === String(filter.interviewReport)
        );
        return makeChain(list);
    };
    mockInterviewModel.findOne = (filter = {}) => {
        const found = sessionsStore.find(
            (s) => String(s._id) === String(filter._id) && String(s.user) === String(filter.user)
        ) || null;
        return makeChain(found);
    };

    const tokenA = jwt.sign({ id: userA.toString(), username: "alice", email: "a@test.com" }, process.env.JWT_SECRET);
    const tokenB = jwt.sign({ id: userB.toString(), username: "bob", email: "b@test.com" }, process.env.JWT_SECRET);

    const app = require("../src/app");
    const server = await new Promise((resolve) => {
        const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const { port } = server.address();

    try {
        await test("Start rejects invalid report ID (400)", async () => {
            const res = await sendReq({ port, method: "POST", path: "/api/mock-interview/start/invalid", cookie: `token=${tokenA}` });
            assert.strictEqual(res.status, 400);
        });

        await test("Start blocks another user's report (404)", async () => {
            const res = await sendReq({ port, method: "POST", path: `/api/mock-interview/start/${reportA._id}`, cookie: `token=${tokenB}` });
            assert.strictEqual(res.status, 404);
        });

        let sessionId = null;
        await test("Start creates 2-question chat session with greeting + Q1 (201, no-store)", async () => {
            const res = await sendReq({
                port,
                method: "POST",
                path: `/api/mock-interview/start/${reportA._id}`,
                cookie: `token=${tokenA}`,
                body: { difficulty: "hard", focus: "mixed", totalQuestions: 2 },
            });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.headers["cache-control"], "no-store");
            assert.strictEqual(res.json.session.status, "in_progress");
            assert.strictEqual(res.json.session.totalQuestions, 2);
            assert.strictEqual(res.json.session.messages.length, 1);
            assert.strictEqual(res.json.session.messages[0].questionNumber, 1);
            sessionId = res.json.session._id;
        });

        await test("Answer rejects empty message (400)", async () => {
            const res = await sendReq({
                port,
                method: "POST",
                path: `/api/mock-interview/${sessionId}/answer`,
                cookie: `token=${tokenA}`,
                body: { answer: "   " },
            });
            assert.strictEqual(res.status, 400);
        });

        await test("Answer rejects message over 4000 characters (400)", async () => {
            const res = await sendReq({
                port,
                method: "POST",
                path: `/api/mock-interview/${sessionId}/answer`,
                cookie: `token=${tokenA}`,
                body: { answer: "a".repeat(4001) },
            });
            assert.strictEqual(res.status, 400);
        });

        await test("Answer blocks another user's session (404)", async () => {
            const res = await sendReq({
                port,
                method: "POST",
                path: `/api/mock-interview/${sessionId}/answer`,
                cookie: `token=${tokenB}`,
                body: { answer: "Trying to hijack session" },
            });
            assert.strictEqual(res.status, 404);
        });

        await test("Submitting Q1 answer stores evaluation and asks Q2", async () => {
            const res = await sendReq({
                port,
                method: "POST",
                path: `/api/mock-interview/${sessionId}/answer`,
                cookie: `token=${tokenA}`,
                body: { answer: "I use distributed locks and TTL jitter to avoid stampedes." },
            });
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.json.isCompleted, false);
            assert.strictEqual(res.json.evaluation.score, 7);
            assert.strictEqual(res.json.session.answeredCount, 1);
            assert.strictEqual(res.json.session.messages.length, 3);
            assert.strictEqual(res.json.session.messages[2].questionNumber, 2);
        });

        await test("Submitting final Q2 auto-completes and computes overallScore = 80", async () => {
            const res = await sendReq({
                port,
                method: "POST",
                path: `/api/mock-interview/${sessionId}/answer`,
                cookie: `token=${tokenA}`,
                body: { answer: "We traced connection pool exhaustion via metrics and added pool caps." },
            });
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.json.isCompleted, true);
            assert.strictEqual(res.json.session.status, "completed");
            assert.strictEqual(res.json.session.overallScore, 80);
            assert.ok(res.json.session.summary.includes("Strong overall readiness"));
            assert.strictEqual(evalCall, 2);
        });

        await test("Answering an already-completed session returns 400", async () => {
            const res = await sendReq({
                port,
                method: "POST",
                path: `/api/mock-interview/${sessionId}/answer`,
                cookie: `token=${tokenA}`,
                body: { answer: "One more message" },
            });
            assert.strictEqual(res.status, 400);
        });

        await test("List & fetch mock sessions enforce ownership", async () => {
            const listA = await sendReq({ port, path: `/api/mock-interview/report/${reportA._id}`, cookie: `token=${tokenA}` });
            assert.strictEqual(listA.status, 200);
            assert.strictEqual(listA.json.sessions.length, 1);

            const listB = await sendReq({ port, path: `/api/mock-interview/report/${reportA._id}`, cookie: `token=${tokenB}` });
            assert.strictEqual(listB.status, 200);
            assert.strictEqual(listB.json.sessions.length, 0);

            const getB = await sendReq({ port, path: `/api/mock-interview/${sessionId}`, cookie: `token=${tokenB}` });
            assert.strictEqual(getB.status, 404);
        });

        await test("Ending an in-progress session early computes partial score and completes", async () => {
            const started = await sendReq({
                port,
                method: "POST",
                path: `/api/mock-interview/start/${reportA._id}`,
                cookie: `token=${tokenA}`,
                body: { totalQuestions: 5 },
            });
            const sId = started.json.session._id;
            const finished = await sendReq({
                port,
                method: "POST",
                path: `/api/mock-interview/${sId}/finish`,
                cookie: `token=${tokenA}`,
            });
            assert.strictEqual(finished.status, 200);
            assert.strictEqual(finished.json.session.status, "completed");
            assert.strictEqual(finished.json.session.overallScore, 0);
        });

        console.log(`\nALL ${passed} MOCK INTERVIEW TESTS PASSED.`);
    } finally {
        await new Promise((r) => server.close(r));
    }
}

main().catch((err) => {
    console.error("MOCK INTERVIEW TEST FAILED:", err);
    process.exit(1);
});
