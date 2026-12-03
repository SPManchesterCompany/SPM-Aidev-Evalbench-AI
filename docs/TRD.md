# EvalBench — Technical Requirements Document

## 1. Architecture (zero → high level)

EvalBench is a single zero-dependency Node.js process. At the lowest level
it is three built-in modules: `node:http` (server and routing),
`node:sqlite` (persistence) and `node:crypto` (password hashing with
scrypt, session tokens). Above that sits a small explicit router
(`src/app.js`) that matches `[method, pattern, ...handlers]` route tables
from `src/routes/*.js`, supports `:params`, parses JSON bodies and serves
the static console from `web/`. Domain execution (runs and comparisons) is
shared between the seed and the API in `src/seed.js`, and all scoring lives
in one pure module, `src/ai/engine.js`, which takes plain
(expected, predicted) pairs in and returns metrics — it never touches the
database or the network, so it is trivially testable and every number in
the system comes from the same code path. The web console is a hash-routed
SPA that calls the same public API; there are no server-rendered shortcuts.

Request flow for a run: `POST /api/v1/runs` → auth middleware loads the
user and project → the route resolves set + configuration (404 if they
belong to another project) → `executeRun` resolves one prediction per case
→ the engine computes metrics → run + prediction rows are persisted → the
response carries the run summary and full metric breakdown.

## 2. Module map

| Module | Responsibility |
|---|---|
| `backend/src/server.js` | HTTP server bootstrap (PORT/HOST), signal handling |
| `backend/src/app.js` | Router, `/health`, body parsing, static serving |
| `backend/src/db.js` | SQLite connection + schema (11 tables) |
| `backend/src/seed-data.js` | Seeded sets, cases, configurations, per-variant prediction maps |
| `backend/src/seed.js` | Workspace seeding; `createProject`, `executeRun`, `createComparison` shared with routes |
| `backend/src/ai/engine.js` | Metrics, confusion matrix, run comparison, keyword classifier |
| `backend/src/middleware/auth.js` | Bearer-token auth, owner guard, `myProject` scoping |
| `backend/src/middleware/errors.js` | Error → JSON mapping (incl. UNIQUE → 409) |
| `backend/src/middleware/validate.js` | Required-field validation (400) |
| `backend/src/routes/auth.js` | Register / login / logout / profile (5 endpoints) |
| `backend/src/routes/evals.js` | Sets, cases, configurations, runs, comparisons (13 endpoints) |
| `backend/src/routes/misc.js` | Dashboard, project, reports, notifications (7 endpoints) |
| `backend/src/utils/respond.js` | JSON responses + static file serving |
| `backend/src/utils/tokens.js` | Session tokens, reference codes, scrypt password hashing |
| `web/app.js` | SPA: 10 views, all API-backed |
| `tests/run-tests.js` | Live HTTP test harness (fresh temp DB per run) |
| `preview/make_screenshots.py` | PIL renderer for the 10 screenshots |

## 3. Algorithms — exactly as implemented

### 3.1 Metrics (`computeMetrics`)

Input: ordered pairs `{expected, predicted}` and the set's ordered label
list. For each label L:

- TP(L) = #{expected = L ∧ predicted = L}
- FP(L) = #{predicted = L ∧ expected ≠ L}
- FN(L) = #{expected = L ∧ predicted ≠ L}
- precision(L) = TP / (TP + FP), or 0 if TP + FP = 0
- recall(L) = TP / (TP + FN), or 0 if TP + FN = 0
- F1(L) = 2·P·R / (P + R), or 0 if P + R = 0

accuracy = correct / total (0 if total = 0). Macro precision / recall / F1
are the unweighted means of the per-label values across **all** labels in
the set (means are taken over the per-label values rounded to 4 dp).
Confusion matrix cell [i][j] counts cases with expected = labels[i] and
predicted = labels[j]. Every reported figure passes through
`round4(n) = Math.round((n + ε) × 10000) / 10000`.

Worked canonical example (Ticket Intent, Prompt v1): billing TP=5, FP=1,
FN=2 → P=5/6=0.8333, R=5/7=0.7143, F1=10/13=0.7692; technical TP=6, FP=1,
FN=1 → 6/7 throughout (0.8571); account TP=6, FP=1, FN=0 → P=0.8571, R=1,
F1=12/13=0.9231; accuracy 17/20=0.85; macro-F1 0.8498.

### 3.2 Run comparison (`compareRuns`)

Pairs are aligned by case reference over the same set. Deltas are
candidate − baseline for accuracy and macro-F1 (rounded to 4 dp). A case
is **fixed** when wrong in the baseline and right in the candidate,
**broken** when right then wrong, **unchanged** otherwise (right in both
or wrong in both). Verdict on the macro-F1 delta d with
`REGRESSION_THRESHOLD = 0.02`: d ≤ −0.02 → `regression`;
d ≥ +0.02 → `improvement`; otherwise `stable`.

### 3.3 Prediction resolution (`executeRun`)

For each case, in order: (1) an explicit prediction from the request body
`predictions: [{caseId, predictedLabel}]` — rejected with 400 if the label
is not in the set; (2) the seeded prediction map
`SEEDED_PREDICTIONS[variant + ":" + caseRef]` from `seed-data.js`;
(3) the keyword classifier below.

### 3.4 Keyword classifier (`predictLabel`)

For each label in the set, the score is the count of that label's keywords
appearing as substrings of the lowercased case text (keyword lists live in
the engine: billing, technical, account, positive, negative, neutral).
The highest score wins; ties go to the earliest label in the set's label
order; if every score is 0 the **last** label in the set's order is the
fallback. The function also returns the per-label hit breakdown.

## 4. Data model (11 tables)

| Table | Contents |
|---|---|
| `users` | Accounts: name, email (unique), phone, role (owner/staff), project link, scrypt password hash |
| `sessions` | Bearer tokens with expiry |
| `projects` | Evaluation workspaces: name, slug (unique), team, sector, location |
| `eval_sets` | Labelled sets: project, ref, name, task, labels (JSON array) |
| `eval_cases` | Cases: set + project, ref, text, expected label, expected output |
| `configs` | Configurations: project, name, kind, variant, description |
| `runs` | Runs: project, set, config, reference, name, total/correct, accuracy, macro-F1, creator |
| `predictions` | One row per case per run: expected, predicted, is_correct |
| `comparisons` | Baseline/candidate runs, deltas, verdict, flip counts |
| `reports` | Report snapshots generated from comparisons |
| `notifications` | Per-user notifications |

The same DDL lives in `database/schema.sql` and in `backend/src/db.js`.
Every domain row carries `project_id`; routes resolve rows through the
caller's project and return 404 for another project's data.

## 5. Endpoint inventory (25 `/api/v1` endpoints + `GET /health`)

Auth (5): `POST auth/register`, `POST auth/login`, `POST auth/logout`,
`GET auth/me`, `PUT auth/me`.
Sets & cases (4): `GET eval-sets`, `POST eval-sets`, `GET eval-sets/:id`,
`POST eval-sets/:id/cases`.
Configurations (3): `GET configs`, `POST configs`, `GET configs/:id`.
Runs (3): `GET runs`, `POST runs`, `GET runs/:id`.
Comparisons (3): `GET comparisons`, `POST comparisons`,
`GET comparisons/:id`.
Workspace (7): `GET dashboard`, `GET project`, `PUT project` (owner),
`GET reports`, `POST reports`, `GET notifications`,
`PATCH notifications/read`.
Plus `GET /health` and static serving of `web/` at `/`.

## 6. File inventory (40 files)

Docs (5): `README.md`, `PRD.md`, `TRD.md`, `VERIFICATION.md`,
`PROJECT-DETAILS.md`.
Backend (16): `backend/README.md`, `backend/package.json`,
`backend/src/server.js`, `backend/src/app.js`, `backend/src/db.js`,
`backend/src/seed.js`, `backend/src/seed-data.js`,
`backend/src/ai/engine.js`, `backend/src/middleware/auth.js`,
`backend/src/middleware/errors.js`, `backend/src/middleware/validate.js`,
`backend/src/routes/auth.js`, `backend/src/routes/evals.js`,
`backend/src/routes/misc.js`, `backend/src/utils/respond.js`,
`backend/src/utils/tokens.js`.
Database (3): `database/README.md`, `database/schema.sql`,
`database/seed.sql`.
Web (3): `web/index.html`, `web/app.js`, `web/styles.css`.
Tests (1): `tests/run-tests.js`.
Preview (2): `preview/make_screenshots.py`, `preview/shot-config.json`.
Screenshots (10): `screenshots/01-dashboard.png` …
`screenshots/10-settings-help.png`.

## 7. Testing approach

`tests/run-tests.js` spawns the real server against a fresh temporary
SQLite database (unique temp dir per run, removed afterwards) and drives
it over HTTP: seeded-workspace assertions, 17 labelled expected-output
cases (EB-01…EB-17) whose expected values are literal hand-computed
fractions in the test file (never copied from engine output), auth /
role / scoping checks, validation failures, and full create-run-compare-
report flows. It prints one `PASS`/`FAIL` line per check and a summary;
exit code is non-zero on any failure. `node --check` passes on every
JavaScript file.

## 8. Production notes

The run interface is the seam for hosted models: a production connector
for OpenAI, Anthropic, Google or Azure OpenAI would supply predictions
through the same explicit-predictions path the tests already exercise,
with cost/latency capture added to the run row. Labelled-set import
(CSV/JSONL), per-project verdict thresholds and CI-triggered regression
runs are sequenced in the PRD backlog. Nothing in the shipped product
depends on a network call or an API key.
