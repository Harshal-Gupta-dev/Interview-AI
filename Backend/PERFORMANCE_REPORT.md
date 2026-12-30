# Interview-AI Performance & Optimization Report

Tracks verified, phase-by-phase improvements across **latency, throughput, payload size, caching, reliability, and frontend bundle size**.

> **Benchmark Environment Note**
> - Node.js: `v24.11.1`
> - Automated sandbox runs use `--mode=synthetic` (real Express 5 server, JWT auth, cookie parsing, serialization, and HTTP loopback with stubbed Mongoose queries) because outbound MongoDB Atlas DNS is blocked in the sandbox (`ECONNREFUSED`).
> - Note: Latency/throughput numbers include local sandbox CPU scheduling variability; **payload byte counts, HTTP headers, encoding, schema checks, and test assertions are exact**.
> - To capture real Atlas DB + network numbers on your machine at any phase, run:
>   ```bash
>   cd Backend && node scripts/benchmark.js --label=<phase-name>-live --mode=live --requests=120 --concurrency=10
>   ```

---

## Phase 1 — Baseline Benchmarks & Critical Reliability Fixes

**Status:** Complete  
**Goal:** Establish a reproducible before/after baseline and fix reliability/security bugs before performance tuning.

### Changes Made
1. **Added zero-dependency benchmark harness** ([scripts/benchmark.js](scripts/benchmark.js)) saving JSON snapshots to `Backend/benchmarks/`.
2. **Added offline reliability test suite** ([scripts/test-phase1.js](scripts/test-phase1.js)).
3. **Fixed critical bugs**:
   - [src/controller/interview.controller.js](src/controller/interview.controller.js):
     - Added missing `return` after `404` in `getinterviewReportbyIdController` (prevents `ERR_HTTP_HEADERS_SENT` crash).
     - Enforced ownership (`{ _id: interviewReportId, user: req.user.id }`) in `generateResumePdfController` (prevents cross-user report access).
     - Added `mongoose.Types.ObjectId.isValid` checks returning `400` instead of `500` `CastError`.
     - Validated `jobDescription`, required `resume` or `selfDescription`, and enforced PDF MIME type (`application/pdf`) before invoking `pdf-parse`.
     - Handled optional `req.file` cleanly (fixes crash on self-description-only submissions) and removed redundant `await parsedData.text`.
     - Wrapped all controllers in `try/catch` and removed unused `application` import.
   - [src/models/interviewreport.model.js](src/models/interviewreport.model.js):
     - Fixed `ref: "users"` → `ref: "user"` to match registered model name.
     - Removed unused `zod` import.
   - [server.js](server.js) & [src/config/db.js](src/config/db.js):
     - Awaited `connectToDB()` **before** `app.listen(PORT)` so traffic isn't accepted before MongoDB is ready.
     - Added graceful shutdown (`SIGTERM` / `SIGINT`) closing HTTP server and Mongoose connection cleanly.
   - [src/controller/user.controller.js](src/controller/user.controller.js):
     - Removed dead commented-out duplicate code (~160 lines).
     - Made `cookieOptions` env-aware (`secure: true; sameSite: "none"` in production / Render; `secure: false; sameSite: "lax"` locally over HTTP).
     - Added `try/catch`, input validation on login, and `404` guard in `getmeUserController` when user no longer exists.

### Phase 1 Baseline Metrics (`benchmarks/phase1-clean-baseline.json`)

Dataset: 20 interview reports per user · 200 requests · concurrency 10 · `--mode=synthetic`

| Endpoint | Status | p50 (ms) | p95 (ms) | p99 (ms) | Throughput (req/s) | Raw Bytes | Wire Bytes | Encoding | Cache-Control | X-Response-Time |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `GET /api/auth/get-me` | 200 | 21.55 | 51.41 | 72.56 | 363.15 | 133 B | 133 B | `identity` | none | no |
| `GET /api/interview/` | 200 | 28.68 | 59.47 | 86.46 | 290.00 | 2,952 B | 2,952 B | `identity` | none | no |
| `GET /api/interview/report/:id` | 200 | 27.58 | 43.50 | 50.11 | 338.39 | 15,010 B | 15,010 B | `identity` | none | no |

### Health & Correctness Checks
| Check | Before Phase 1 | After Phase 1 |
| --- | :---: | :---: |
| Missing report ID (`GET /api/interview/report/:id`) | `404` + attempted 2nd response (bug) | `404` clean single response |
| `GET /health` endpoint | `404` (not implemented) | `404` (scheduled for Phase 2) |
| Cross-user PDF access (`POST /api/interview/resume/pdf/:id`) | Allowed via `findById` | Blocked (`404`) |
| Self-description-only `POST /api/interview/` | Crashed on `req.file.buffer` | Returns `201` cleanly |
| Non-PDF upload (`.docx`) | Attempted `pdf-parse` | Rejected (`400`) |
| `interviewReport.user` Mongoose `ref` | `"users"` (mismatch) | `"user"` |

### Test Results
- `node --check server.js`: **PASS**
- `node scripts/test-phase1.js`: **9 / 9 PASSED**
  - Missing report returns `404` without double-send crash
  - Invalid report `ObjectId` returns `400`
  - PDF generation blocks access to another user's report (`404`)
  - PDF generation validates `ObjectId` (`400`)
  - Report creation rejects missing `jobDescription` (`400`)
  - Report creation rejects missing resume & `selfDescription` (`400`)
  - Report creation rejects non-PDF upload (`400`)
  - Report creation succeeds with `selfDescription` only (`201`)
  - `get-me` returns `404` when user no longer exists

### Frontend Baseline Build (`vite build`)
| Asset | Raw Size | Gzip Size | Notes |
| --- | :---: | :---: | --- |
| `dist/index.html` | 0.54 kB | 0.34 kB | Warning: `/src/style.css` does not exist (runtime 404) |
| `dist/assets/index-*.css` | 32.97 kB | 6.40 kB | Single CSS bundle |
| `dist/assets/index-*.js` | 363.41 kB | 114.18 kB | Single JS bundle (no route code splitting yet) |

### Puppeteer Check
- Local Chrome binary for Puppeteer v25 is not currently cached at `Backend/.cache/puppeteer/` (`EXISTS: false`).
- Phase 3 will optimize and unit-test Puppeteer pooling/concurrency/request-interception, plus provide a cold-vs-warm PDF benchmark command to run after `npm run build` on a networked machine.

### Phase 1 Improvement Summary
- Reliability & correctness phase: **eliminated 5 crash/security bugs**, established reproducible baseline JSON (`phase1-clean-baseline.json`), and confirmed **uncompressed payloads** (`2.95 KB` list, `15.01 KB` report) and **no HTTP caching/timing/health endpoints** — prime targets for Phase 2.
