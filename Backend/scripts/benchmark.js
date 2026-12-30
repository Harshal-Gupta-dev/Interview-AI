/**
 * Zero-dependency HTTP & Puppeteer benchmark script for Interview-AI Backend.
 * Usage:
 *   node scripts/benchmark.js --label=phase1-baseline --mode=auto
 *   node scripts/benchmark.js --label=phase2-after --mode=auto --save
 *
 * Modes:
 *   live      - connects to MONGO_URI, seeds temporary benchmark user/reports, cleans up after.
 *   synthetic - stubs Mongoose model methods with realistic in-memory documents to measure
 *               pure Express + middleware + auth + serialization + compression overhead
 *               when MongoDB Atlas is unreachable (e.g. offline/sandboxed environments).
 *   auto      - tries live MongoDB first (3s timeout); falls back to synthetic clearly tagged.
 */

const fs = require("fs");
const path = require("path");
const http = require("http");
const zlib = require("zlib");
const { performance } = require("perf_hooks");

require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

function parseArgs() {
    const args = {};
    for (const raw of process.argv.slice(2)) {
        const [k, v] = raw.replace(/^--/, "").split("=");
        args[k] = v === undefined ? true : v;
    }
    return {
        label: args.label || `bench-${Date.now()}`,
        mode: args.mode || "auto",
        requests: Number(args.requests || 60),
        concurrency: Number(args.concurrency || 6),
        save: args.save !== "false",
    };
}

function percentile(sorted, p) {
    if (!sorted.length) return 0;
    const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
    return Number(sorted[Math.max(0, idx)].toFixed(2));
}

function buildSampleReport(userId, idx) {
    const makeQuestions = (prefix, count) =>
        Array.from({ length: count }, (_, i) => ({
            question: `${prefix} Question ${i + 1}: Explain how you would design and optimize a high-throughput distributed service for interview analytics at scale (scenario ${idx}).`,
            intention: `Evaluates candidate understanding of concurrency control, latency budgets, caching strategies, and trade-offs across database indexes and stateless horizontal scaling.`,
            answer: `Start by defining SLOs (p95 latency, throughput, error budget). Measure bottlenecks with profiling, apply targeted indexing and connection pooling, cache deterministic payloads using content hashes, compress HTTP responses with Brotli/Gzip, and verify gains via repeatable load tests.`
        }));

    return {
        _id: new mongoose.Types.ObjectId(),
        user: userId,
        title: `Senior Full-Stack Engineer — Prep Blueprint #${idx + 1}`,
        matchScore: 72 + (idx % 25),
        jobDescription: "Senior Full-Stack Engineer building scalable AI-powered Node.js/Express/MongoDB/React applications. ".repeat(18),
        resume: "Experienced engineer specializing in JavaScript, TypeScript, Node.js, React, MongoDB, Redis, Docker, and cloud performance optimization. ".repeat(16),
        selfDescription: "I build fast, reliable full-stack products with measurable latency and throughput improvements.",
        technicalQuestion: makeQuestions("Technical", 8),
        behavioralQuestion: makeQuestions("Behavioral", 5),
        skillGaps: Array.from({ length: 6 }, (_, i) => ({
            skill: `Distributed System Topic ${i + 1}`,
            severity: i % 3 === 0 ? "High" : i % 3 === 1 ? "Medium" : "Low"
        })),
        preparationPlan: Array.from({ length: 7 }, (_, d) => ({
            day: `Day ${d + 1}`,
            focus: `Core Focus Area ${d + 1}: Performance & Architecture`,
            tasks: [
                "Review database indexing and query execution plans",
                "Practice explaining latency vs throughput trade-offs",
                "Solve 2 timed coding exercises focusing on time/space complexity"
            ]
        })),
        createdAt: new Date(Date.now() - idx * 86400000),
        updatedAt: new Date(Date.now() - idx * 86400000),
        __v: 0
    };
}

function sendHttpRequest({ port, method = "GET", reqPath, cookie, acceptEncoding = "gzip, deflate, br" }) {
    return new Promise((resolve, reject) => {
        const start = performance.now();
        const headers = { "Accept-Encoding": acceptEncoding };
        if (cookie) headers.Cookie = cookie;

        const req = http.request({ hostname: "127.0.0.1", port, path: reqPath, method, headers }, (res) => {
            const chunks = [];
            res.on("data", (c) => chunks.push(c));
            res.on("end", () => {
                const elapsed = performance.now() - start;
                const rawBuf = Buffer.concat(chunks);
                const encoding = res.headers["content-encoding"] || "identity";
                let decodedLen = rawBuf.length;
                try {
                    if (encoding === "gzip") decodedLen = zlib.gunzipSync(rawBuf).length;
                    else if (encoding === "br") decodedLen = zlib.brotliDecompressSync(rawBuf).length;
                    else if (encoding === "deflate") decodedLen = zlib.inflateSync(rawBuf).length;
                } catch {
                    decodedLen = rawBuf.length;
                }
                resolve({
                    status: res.statusCode,
                    elapsed,
                    wireBytes: rawBuf.length,
                    rawBytes: decodedLen,
                    encoding,
                    cacheControl: res.headers["cache-control"] || null,
                    responseTimeHeader: res.headers["x-response-time"] || null,
                });
            });
        });
        req.on("error", reject);
        req.end();
    });
}

async function benchEndpoint(name, opts) {
    const { port, reqPath, cookie, requests, concurrency, method = "GET" } = opts;

    // Warm-up requests
    for (let i = 0; i < 3; i++) {
        await sendHttpRequest({ port, method, reqPath, cookie });
    }

    const latencies = [];
    const wireSizes = [];
    const rawSizes = [];
    const statuses = {};
    let encoding = "identity";
    let cacheControl = null;
    let hasTimingHeader = false;

    const wallStart = performance.now();
    let completed = 0;

    async function worker() {
        while (true) {
            const current = completed++;
            if (current >= requests) break;
            const r = await sendHttpRequest({ port, method, reqPath, cookie });
            latencies.push(r.elapsed);
            wireSizes.push(r.wireBytes);
            rawSizes.push(r.rawBytes);
            statuses[r.status] = (statuses[r.status] || 0) + 1;
            encoding = r.encoding;
            cacheControl = r.cacheControl;
            if (r.responseTimeHeader) hasTimingHeader = true;
        }
    }

    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    const wallMs = performance.now() - wallStart;
    latencies.sort((a, b) => a - b);

    const avg = (arr) => arr.length ? Number((arr.reduce((s, v) => s + v, 0) / arr.length).toFixed(2)) : 0;

    return {
        name,
        path: reqPath,
        requests,
        concurrency,
        statuses,
        throughputRps: Number(((requests / wallMs) * 1000).toFixed(2)),
        latencyMs: {
            min: Number((latencies[0] || 0).toFixed(2)),
            avg: avg(latencies),
            p50: percentile(latencies, 50),
            p95: percentile(latencies, 95),
            p99: percentile(latencies, 99),
            max: Number((latencies[latencies.length - 1] || 0).toFixed(2)),
        },
        payloadBytes: {
            raw: Math.round(avg(rawSizes)),
            wire: Math.round(avg(wireSizes)),
            encoding,
        },
        cacheControl,
        hasTimingHeader,
    };
}

function makeQueryChain(resultValue) {
    const chain = {
        _skip: 0,
        _limit: null,
        _projection: null,
        _lean: false,
        sort() { return chain; },
        skip(n) { chain._skip = n; return chain; },
        limit(n) { chain._limit = n; return chain; },
        select(proj) {
            chain._projection = proj;
            return chain;
        },
        lean() {
            chain._lean = true;
            return chain;
        },
        _apply(val) {
            let out = val;
            if (Array.isArray(out)) {
                const end = chain._limit != null ? chain._skip + chain._limit : undefined;
                out = out.slice(chain._skip, end);
            }
            return applyProjection(out, chain._projection);
        },
        exec() { return Promise.resolve(resultValue).then((v) => chain._apply(v)); },
        then(resolve, reject) { return Promise.resolve(resultValue).then((v) => chain._apply(v)).then(resolve, reject); },
    };
    return chain;
}

function applyProjection(value, proj) {
    if (!proj || !value) return value;
    const projectOne = (doc) => {
        const obj = { ...doc };
        const tokens = String(proj).trim().split(/\s+/).filter(Boolean);
        const isExclusion = tokens.every((t) => t.startsWith("-"));
        if (isExclusion) {
            for (const t of tokens) delete obj[t.slice(1)];
            return obj;
        }
        const out = { _id: obj._id };
        for (const t of tokens) {
            if (t.startsWith("-")) continue;
            if (obj[t] !== undefined) out[t] = obj[t];
        }
        return out;
    };
    return Array.isArray(value) ? value.map(projectOne) : projectOne(value);
}

async function run() {
    const opts = parseArgs();
    const secret = process.env.JWT_SECRET || "bench-local-secret";
    process.env.JWT_SECRET = secret;

    const userModel = require("../src/models/user.model");
    const blacklistTokenModel = require("../src/models/blacklisttoken.model");
    const interviewReportModel = require("../src/models/interviewreport.model");

    let activeMode = opts.mode;
    if (activeMode === "auto") {
        if (!process.env.MONGO_URI) {
            activeMode = "synthetic";
        } else {
            try {
                await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 3000 });
                activeMode = "live";
            } catch {
                activeMode = "synthetic";
            }
        }
    } else if (activeMode === "live") {
        await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    }

    const userId = new mongoose.Types.ObjectId();
    const sampleUser = {
        _id: userId,
        username: "bench_user",
        email: "bench@example.com",
        password: "$2b$10$syntheticHashedPasswordForBenchmarkOnly1234567890",
    };
    const sampleReports = Array.from({ length: 20 }, (_, i) => buildSampleReport(userId, i));
    let targetReportId = sampleReports[0]._id.toString();

    const cleanup = [];
    if (activeMode === "live") {
        const createdUser = await userModel.create({
            username: `bench_${Date.now()}`,
            email: `bench_${Date.now()}@example.com`,
            password: sampleUser.password,
        });
        sampleUser._id = createdUser._id;
        cleanup.push(() => userModel.deleteOne({ _id: createdUser._id }));

        const docs = sampleReports.map((r) => ({ ...r, user: createdUser._id }));
        await interviewReportModel.insertMany(docs);
        targetReportId = docs[0]._id.toString();
        cleanup.push(() => interviewReportModel.deleteMany({ user: createdUser._id }));
    } else {
        // Patch Mongoose query methods in-memory for realistic local HTTP benchmarking
        const origBlacklistFindOne = blacklistTokenModel.findOne.bind(blacklistTokenModel);
        const origUserFindById = userModel.findById.bind(userModel);
        const origReportFind = interviewReportModel.find.bind(interviewReportModel);
        const origReportFindOne = interviewReportModel.findOne.bind(interviewReportModel);
        const origReportCount = interviewReportModel.countDocuments.bind(interviewReportModel);

        // Yield to the event loop without Windows 15.6ms setTimeout tick jitter
        const waitDb = () => new Promise((r) => setImmediate(r));

        blacklistTokenModel.findOne = () => makeQueryChain(waitDb().then(() => null));
        userModel.findById = () => makeQueryChain(waitDb().then(() => sampleUser));
        interviewReportModel.find = () => makeQueryChain(sampleReports);
        interviewReportModel.findOne = (filter = {}) => {
            const match = sampleReports.find((r) => {
                if (filter._id && String(r._id) !== String(filter._id)) return false;
                if (filter.user && String(r.user) !== String(filter.user)) return false;
                return true;
            }) || null;
            return makeQueryChain(match);
        };
        interviewReportModel.countDocuments = () => Promise.resolve(sampleReports.length);

        cleanup.push(async () => {
            blacklistTokenModel.findOne = origBlacklistFindOne;
            userModel.findById = origUserFindById;
            interviewReportModel.find = origReportFind;
            interviewReportModel.findOne = origReportFindOne;
            interviewReportModel.countDocuments = origReportCount;
        });
    }

    const token = jwt.sign(
        { id: sampleUser._id.toString(), username: sampleUser.username, email: sampleUser.email },
        secret,
        { expiresIn: "1d" }
    );
    const cookie = `token=${token}`;

    const app = require("../src/app");
    const server = await new Promise((resolve) => {
        const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const { port } = server.address();

    try {
        const results = {
            label: opts.label,
            timestamp: new Date().toISOString(),
            mode: activeMode,
            dataset: { reportsCount: sampleReports.length },
            nodeVersion: process.version,
            endpoints: {},
        };

        results.endpoints.getMe = await benchEndpoint("GET /api/auth/get-me", {
            port, reqPath: "/api/auth/get-me", cookie, requests: opts.requests, concurrency: opts.concurrency,
        });
        results.endpoints.listReports = await benchEndpoint("GET /api/interview/", {
            port, reqPath: "/api/interview/", cookie, requests: opts.requests, concurrency: opts.concurrency,
        });
        results.endpoints.getReportById = await benchEndpoint("GET /api/interview/report/:id", {
            port, reqPath: `/api/interview/report/${targetReportId}`, cookie, requests: opts.requests, concurrency: opts.concurrency,
        });

        // Quick 404 check on missing report (catches double-send bug)
        const missingCheck = await sendHttpRequest({
            port, reqPath: `/api/interview/report/${new mongoose.Types.ObjectId()}`, cookie,
        });
        results.checks = {
            missingReportStatus: missingCheck.status,
            healthEndpointStatus: (await sendHttpRequest({ port, reqPath: "/health" })).status,
        };

        if (opts.save) {
            const outDir = path.resolve(__dirname, "../benchmarks");
            fs.mkdirSync(outDir, { recursive: true });
            const outPath = path.join(outDir, `${opts.label}.json`);
            fs.writeFileSync(outPath, JSON.stringify(results, null, 2));
            console.log(`Saved benchmark: ${outPath}`);
        }

        console.log(JSON.stringify(results, null, 2));
    } finally {
        await new Promise((r) => server.close(r));
        for (const fn of cleanup) {
            await fn().catch(() => {});
        }
        if (mongoose.connection.readyState !== 0) {
            await mongoose.disconnect().catch(() => {});
        }
    }
}

run().catch((err) => {
    console.error("Benchmark failed:", err);
    process.exit(1);
});
