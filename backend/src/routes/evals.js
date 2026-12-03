"use strict";
// Evaluation sets, cases, configurations, runs and comparisons — the core
// EvalBench domain. All reads are scoped to the caller's project; another
// project's rows return 404.
const { getDb } = require("../db");
const { ok, fail } = require("../utils/respond");
const { requireAuth } = require("../middleware/auth");
const { requireFields } = require("../middleware/validate");
const { setShape, casesOf, executeRun, pairsOf, metricsOf, createComparison, runShape } = require("../seed");

const caseShape = (c) => ({ id: c.id, setId: c.set_id, ref: c.ref, text: c.text,
  expectedLabel: c.expected_label, expectedOutput: c.expected_output, createdAt: c.created_at });
const configShape = (c) => ({ id: c.id, projectId: c.project_id, name: c.name, kind: c.kind,
  variant: c.variant, description: c.description, createdAt: c.created_at });
const comparisonShape = (c) => ({ id: c.id, projectId: c.project_id, baselineRunId: c.baseline_run_id,
  candidateRunId: c.candidate_run_id, reference: c.reference, accuracyDelta: c.accuracy_delta,
  macroF1Delta: c.macro_f1_delta, verdict: c.verdict, fixedCount: c.fixed_count,
  brokenCount: c.broken_count, unchangedCount: c.unchanged_count, createdBy: c.created_by, createdAt: c.created_at });

function mySet(db, projectId, id) {
  return db.prepare("SELECT * FROM eval_sets WHERE id = ? AND project_id = ?").get(Number(id), projectId) || null;
}
function myRun(db, projectId, id) {
  return db.prepare("SELECT * FROM runs WHERE id = ? AND project_id = ?").get(Number(id), projectId) || null;
}
function runDetail(db, run) {
  const set = db.prepare("SELECT * FROM eval_sets WHERE id = ?").get(run.set_id);
  const metrics = metricsOf(db, run);
  const cases = pairsOf(db, run.id).map((p) => ({ ...p, isCorrect: p.expected === p.predicted }));
  return { run: runShape(run), set: setShape(set), metrics, cases };
}

module.exports = [
  // ---- Evaluation sets ----
  ["GET", "/api/v1/eval-sets", requireAuth, async (req, res) => {
    const { myProject } = require("../middleware/auth");
    const p = myProject(req); if (!p) return fail(res, 404, "NO_PROJECT", "No project is attached to this account");
    const db = getDb();
    const rows = db.prepare("SELECT * FROM eval_sets WHERE project_id = ? ORDER BY id").all(p.id);
    return ok(res, { sets: rows.map((s) => ({ ...setShape(s),
      caseCount: db.prepare("SELECT COUNT(*) AS n FROM eval_cases WHERE set_id = ?").get(s.id).n,
      runCount: db.prepare("SELECT COUNT(*) AS n FROM runs WHERE set_id = ?").get(s.id).n })) });
  }],
  ["POST", "/api/v1/eval-sets", requireAuth, async (req, res) => {
    requireFields(req.body, ["name", "labels"]);
    const { myProject } = require("../middleware/auth");
    const p = myProject(req); if (!p) return fail(res, 404, "NO_PROJECT", "No project is attached to this account");
    const labels = Array.isArray(req.body.labels) ? req.body.labels.map(String).filter(Boolean) : [];
    if (labels.length < 2) return fail(res, 400, "BAD_LABELS", "An evaluation set needs at least two labels");
    const db = getDb();
    const cases = (req.body.cases || []).map((c, i) => ({ ref: c.ref || ("CASE-" + String(i + 1).padStart(2, "0")),
      text: c.text, expectedLabel: c.expectedLabel, expectedOutput: c.expectedOutput || "" }));
    for (const c of cases) {
      if (!c.text || !labels.includes(c.expectedLabel))
        return fail(res, 400, "BAD_CASE", "Every case needs text and an expected label from the set's labels");
    }
    const { insertSet } = require("../seed");
    const set = insertSet(db, p.id, { ref: req.body.ref || "", name: req.body.name, task: req.body.task || "", labels, cases });
    return ok(res, { set: { ...setShape(set), caseCount: cases.length } }, 201);
  }],
  ["GET", "/api/v1/eval-sets/:id", requireAuth, async (req, res, params) => {
    const { myProject } = require("../middleware/auth");
    const p = myProject(req); if (!p) return fail(res, 404, "NO_PROJECT", "No project is attached to this account");
    const db = getDb();
    const s = mySet(db, p.id, params.id);
    if (!s) return fail(res, 404, "SET_NOT_FOUND", "Evaluation set not found");
    return ok(res, { set: setShape(s), cases: casesOf(db, s.id).map(caseShape) });
  }],
  ["POST", "/api/v1/eval-sets/:id/cases", requireAuth, async (req, res, params) => {
    requireFields(req.body, ["text", "expectedLabel"]);
    const { myProject } = require("../middleware/auth");
    const p = myProject(req); if (!p) return fail(res, 404, "NO_PROJECT", "No project is attached to this account");
    const db = getDb();
    const s = mySet(db, p.id, params.id);
    if (!s) return fail(res, 404, "SET_NOT_FOUND", "Evaluation set not found");
    const labels = JSON.parse(s.labels || "[]");
    if (!labels.includes(req.body.expectedLabel))
      return fail(res, 400, "BAD_LABEL", "Expected label must be one of: " + labels.join(", "));
    const n = db.prepare("SELECT COUNT(*) AS n FROM eval_cases WHERE set_id = ?").get(s.id).n;
    const info = db.prepare(`INSERT INTO eval_cases (set_id, project_id, ref, text, expected_label, expected_output)
      VALUES (?, ?, ?, ?, ?, ?)`)
      .run(s.id, p.id, req.body.ref || ("CASE-" + String(n + 1).padStart(2, "0")), req.body.text,
        req.body.expectedLabel, req.body.expectedOutput || "");
    return ok(res, { case: caseShape(db.prepare("SELECT * FROM eval_cases WHERE id = ?").get(info.lastInsertRowid)) }, 201);
  }],
  // ---- Configurations ----
  ["GET", "/api/v1/configs", requireAuth, async (req, res) => {
    const { myProject } = require("../middleware/auth");
    const p = myProject(req); if (!p) return fail(res, 404, "NO_PROJECT", "No project is attached to this account");
    const rows = getDb().prepare("SELECT * FROM configs WHERE project_id = ? ORDER BY id").all(p.id);
    return ok(res, { configs: rows.map(configShape) });
  }],
  ["POST", "/api/v1/configs", requireAuth, async (req, res) => {
    requireFields(req.body, ["name"]);
    const { myProject } = require("../middleware/auth");
    const p = myProject(req); if (!p) return fail(res, 404, "NO_PROJECT", "No project is attached to this account");
    const db = getDb();
    const info = db.prepare("INSERT INTO configs (project_id, name, kind, variant, description) VALUES (?, ?, ?, ?, ?)")
      .run(p.id, req.body.name, req.body.kind || "prompt-version", req.body.variant || "", req.body.description || "");
    return ok(res, { config: configShape(db.prepare("SELECT * FROM configs WHERE id = ?").get(info.lastInsertRowid)) }, 201);
  }],
  ["GET", "/api/v1/configs/:id", requireAuth, async (req, res, params) => {
    const { myProject } = require("../middleware/auth");
    const p = myProject(req); if (!p) return fail(res, 404, "NO_PROJECT", "No project is attached to this account");
    const c = getDb().prepare("SELECT * FROM configs WHERE id = ? AND project_id = ?").get(Number(params.id), p.id);
    if (!c) return fail(res, 404, "CONFIG_NOT_FOUND", "Configuration not found");
    return ok(res, { config: configShape(c) });
  }],
  // ---- Runs ----
  ["GET", "/api/v1/runs", requireAuth, async (req, res) => {
    const { myProject } = require("../middleware/auth");
    const p = myProject(req); if (!p) return fail(res, 404, "NO_PROJECT", "No project is attached to this account");
    let rows = getDb().prepare("SELECT * FROM runs WHERE project_id = ? ORDER BY id DESC").all(p.id);
    if (req.query.setId) rows = rows.filter((r) => r.set_id === Number(req.query.setId));
    return ok(res, { runs: rows.map(runShape) });
  }],
  ["POST", "/api/v1/runs", requireAuth, async (req, res) => {
    requireFields(req.body, ["setId"]);
    const { myProject } = require("../middleware/auth");
    const p = myProject(req); if (!p) return fail(res, 404, "NO_PROJECT", "No project is attached to this account");
    const db = getDb();
    const set = mySet(db, p.id, req.body.setId);
    if (!set) return fail(res, 404, "SET_NOT_FOUND", "Evaluation set not found");
    let config = null;
    if (req.body.configId) {
      config = db.prepare("SELECT * FROM configs WHERE id = ? AND project_id = ?").get(Number(req.body.configId), p.id);
      if (!config) return fail(res, 404, "CONFIG_NOT_FOUND", "Configuration not found");
    }
    let explicit = null;
    if (Array.isArray(req.body.predictions)) {
      explicit = new Map();
      for (const pr of req.body.predictions) explicit.set(Number(pr.caseId), String(pr.predictedLabel));
    }
    const { run, metrics } = executeRun(db, p, set, config, explicit, req.user.full_name, req.body.name || "");
    return ok(res, { run: runShape(run), metrics }, 201);
  }],
  ["GET", "/api/v1/runs/:id", requireAuth, async (req, res, params) => {
    const { myProject } = require("../middleware/auth");
    const p = myProject(req); if (!p) return fail(res, 404, "NO_PROJECT", "No project is attached to this account");
    const db = getDb();
    const run = myRun(db, p.id, params.id);
    if (!run) return fail(res, 404, "RUN_NOT_FOUND", "Run not found");
    return ok(res, runDetail(db, run));
  }],
  // ---- Comparisons ----
  ["GET", "/api/v1/comparisons", requireAuth, async (req, res) => {
    const { myProject } = require("../middleware/auth");
    const p = myProject(req); if (!p) return fail(res, 404, "NO_PROJECT", "No project is attached to this account");
    const rows = getDb().prepare("SELECT * FROM comparisons WHERE project_id = ? ORDER BY id DESC").all(p.id);
    return ok(res, { comparisons: rows.map(comparisonShape) });
  }],
  ["POST", "/api/v1/comparisons", requireAuth, async (req, res) => {
    requireFields(req.body, ["baselineRunId", "candidateRunId"]);
    const { myProject } = require("../middleware/auth");
    const p = myProject(req); if (!p) return fail(res, 404, "NO_PROJECT", "No project is attached to this account");
    const db = getDb();
    const baseline = myRun(db, p.id, req.body.baselineRunId);
    const candidate = myRun(db, p.id, req.body.candidateRunId);
    if (!baseline || !candidate) return fail(res, 404, "RUN_NOT_FOUND", "Both runs must exist in this project");
    if (baseline.id === candidate.id) return fail(res, 400, "SAME_RUN", "Baseline and candidate must be different runs");
    if (baseline.set_id !== candidate.set_id)
      return fail(res, 400, "DIFFERENT_SETS", "Runs can only be compared on the same evaluation set");
    const { comparison, detail, baselineMetrics, candidateMetrics } = createComparison(db, p, baseline, candidate, req.user.full_name);
    return ok(res, { comparison: comparisonShape(comparison), detail, baselineMetrics, candidateMetrics }, 201);
  }],
  ["GET", "/api/v1/comparisons/:id", requireAuth, async (req, res, params) => {
    const { myProject } = require("../middleware/auth");
    const p = myProject(req); if (!p) return fail(res, 404, "NO_PROJECT", "No project is attached to this account");
    const db = getDb();
    const c = db.prepare("SELECT * FROM comparisons WHERE id = ? AND project_id = ?").get(Number(params.id), p.id);
    if (!c) return fail(res, 404, "COMPARISON_NOT_FOUND", "Comparison not found");
    const baseline = myRun(db, p.id, c.baseline_run_id), candidate = myRun(db, p.id, c.candidate_run_id);
    const { compareRuns } = require("../ai/engine");
    const detail = compareRuns(pairsOf(db, baseline.id), pairsOf(db, candidate.id),
      metricsOf(db, baseline), metricsOf(db, candidate));
    return ok(res, { comparison: comparisonShape(c), baseline: runShape(baseline), candidate: runShape(candidate), detail });
  }],
];
module.exports.runDetail = runDetail;
module.exports.comparisonShape = comparisonShape;
