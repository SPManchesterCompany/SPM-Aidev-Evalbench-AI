# EvalBench — Verification

## Method

1. `node --check` on every JavaScript file (backend, web, tests) — all pass.
2. `node tests/run-tests.js` — boots the real server against a fresh
   temporary SQLite database (unique temp dir per run, deleted afterwards)
   and drives the full product over HTTP: seeded workspace, auth, roles,
   project scoping, set/config/run/comparison/report flows, and 17 labelled
   expected-output cases (EB-01…EB-17) whose expected values are literal
   hand-computed fractions in the test file, computed independently of the
   engine (e.g. billing F1 written as 10/13, sentiment neutral F1 as 8/9).
3. `python3 preview/make_screenshots.py` — renders the 10 console views at
   1440×900 from the seeded figures; screenshots 01 (dashboard) and 06
   (run detail) were visually inspected and their numbers checked against
   the live engine output (accuracy 0.85, macro-F1 0.8498, per-label table
   and confusion matrix [[5,1,1],[1,6,0],[0,0,6]] all match).
4. Counts verified from source: 25 `/api/v1` route registrations in
   `backend/src/routes/*.js` (+ `GET /health` in `app.js`), 11
   `CREATE TABLE` statements in `database/schema.sql`, 40 files total,
   10 views / 10 screenshots. A full-tree scan for the forbidden wording
   (the d-word, and the m/f words named in the build spec) returns no hits.

## Result

```
51 passed, 0 failed
```

## Key evidence (real values from the live run)

- Canonical fixture: Ticket Intent Prompt v1 — accuracy **0.85** (17/20),
  macro-F1 **0.8498**, macro-precision 0.8492, macro-recall 0.8571.
- EB-02: billing TP=5 FP=1 FN=2 → P=0.8333 (5/6), R=0.7143 (5/7),
  F1=0.7692 (10/13). EB-06: confusion matrix [[5,1,1],[1,6,0],[0,0,6]].
- EB-08/EB-09: v1 vs v2 — macro-F1 delta **−0.0006**, verdict **stable**,
  fixed {TKT-03, TKT-09}, broken {TKT-05, TKT-11}, unchanged 16.
- EB-12/EB-13: all-billing run — accuracy 0.35, macro-F1 0.1728; compared
  with v1 → verdict **regression**, delta −0.677, fixed 2 / broken 12.
- EB-14/EB-15: perfect run — accuracy 1, macro-F1 1; vs v1 → verdict
  **improvement**, delta +0.1502, fixed 3 / broken 0.
- EB-10/EB-11: sentiment run — accuracy 0.8333 (10/12), macro-F1 0.832;
  positive F1 0.75, negative F1 6/7 ≈ 0.8571, neutral F1 8/9 ≈ 0.8889.
- EB-16/EB-17: keyword-classifier run on a fresh 4-case set predicts
  billing, technical, account, account (zero-score fallback to the last
  label) → accuracy exactly 0.75.
- Health on the seeded database: 1 project, 2 sets, 32 cases, 3 runs.

## Test output (full PASS list)

```
PASS  health reports 1 project, 2 sets, 32 cases, 3 runs - sets=2, cases=32, runs=3
PASS  seeded owner can sign in - owner@signalworksai.co.uk
PASS  wrong password rejected - HTTP 401
PASS  runs need sign-in - HTTP 401
PASS  dashboard stats: 2 sets, 32 cases, 4 configs, 3 runs, 1 comparison, 0 regressions
PASS  ticket set holds 20 cases and sentiment set 12 - ticket=20, sentiment=12
PASS  ticket set detail lists TKT-01..TKT-20 in order - TKT-01..TKT-20
PASS  four configurations are seeded - intent-v1,intent-v2,sentiment-v1,keyword-v1
PASS  EB-01 canonical run accuracy is exactly 17/20 = 0.85 - accuracy=0.85, correct=17
PASS  EB-02 billing TP=5 FP=1 FN=2 gives P=5/6, R=5/7, F1=10/13 - P=0.8333, R=0.7143, F1=0.7692
PASS  EB-03 technical TP=6 FP=1 FN=1 gives P=R=F1=6/7 - F1=0.8571
PASS  EB-04 account TP=6 FP=1 FN=0 gives P=6/7, R=1, F1=12/13 - F1=0.9231
PASS  EB-05 macro scores: macro-F1 0.8498, macro-P 0.8492, macro-R 0.8571
PASS  EB-06 confusion matrix is billing [5,1,1], technical [1,6,0], account [0,0,6]
PASS  EB-07 Prompt v2 also scores 0.85 with macro-F1 0.8492 and billing precision 1 (FP=0)
PASS  EB-08 v1 vs v2: macro-F1 delta -0.0006, verdict stable, fixed 2 / broken 2 / unchanged 16
PASS  EB-09 flips are exactly fixed TKT-03,TKT-09 and broken TKT-05,TKT-11
PASS  EB-10 sentiment run accuracy is 10/12 = 0.8333 - accuracy=0.8333
PASS  EB-11 sentiment per-label F1: positive 0.75, negative 6/7, neutral 8/9, macro-F1 0.832
PASS  run with explicit predictions is created with 201 - HTTP 201
PASS  EB-12 all-billing run: accuracy 7/20 = 0.35, billing P=0.35 R=1 F1=14/27, macro-F1 0.1728
PASS  EB-13 v1 vs all-billing: verdict regression, macro-F1 delta -0.677, fixed 2 / broken 12 / unchanged 6
PASS  EB-14 perfect run scores accuracy 1 and macro-F1 1 - accuracy=1
PASS  EB-15 v1 vs perfect: verdict improvement, macro-F1 delta +0.1502, fixed 3 / broken 0
PASS  comparing a run with itself is a 400 - HTTP 400
PASS  comparing runs from different sets is a 400 - HTTP 400
PASS  a predicted label outside the set's labels is a 400 - HTTP 400 BAD_LABEL
PASS  staff cannot update the project profile (owner only) - HTTP 403
PASS  register creates an owner with an empty workspace - HTTP 201
PASS  duplicate email rejected - HTTP 409 EMAIL_TAKEN
PASS  another project cannot read the seeded set - HTTP 404
PASS  another project cannot read the seeded run - HTTP 404
PASS  unknown set is 404 - HTTP 404
PASS  unknown run is 404 - HTTP 404
PASS  unknown config is 404 - HTTP 404
PASS  new set with inline cases is created with 201 - HTTP 201
PASS  new configuration is created with 201 - HTTP 201
PASS  EB-16 keyword run predicts billing, technical, account, account (zero-score fallback to last label)
PASS  EB-17 keyword run accuracy is exactly 3/4 = 0.75 - accuracy=0.75
PASS  adding a case with a label outside the set is a 400 - HTTP 400
PASS  adding a valid case returns 201 - HTTP 201
PASS  running an empty set is a 400 - HTTP 400 NO_CASES
PASS  a set with fewer than two labels is a 400 - HTTP 400
PASS  report from a comparison is created with 201 and carries the regression verdict - HTTP 201
PASS  reports list holds the seeded report plus the new one - count=2
PASS  project profile is the SignalWorks AI workspace in Ancoats - SignalWorks AI · Ancoats, Manchester
PASS  owner can update the project profile - HTTP 200
PASS  seeded notifications are present - count=2
PASS  marking notifications read succeeds - markedRead=true
PASS  signed-in profile is Maya Patel - Maya Patel
PASS  logout succeeds - signedOut=true

51 passed, 0 failed
```

## Screenshots

10 PNGs in `screenshots/` (01-dashboard … 10-settings-help), each
1440×900 and >10 KB (40–62 KB), rendered from the seeded figures in
`preview/shot-config.json`.
