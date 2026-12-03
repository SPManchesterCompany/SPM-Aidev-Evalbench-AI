"use strict";
// Dashboard, project profile, reports and notifications.
const { getDb } = require("../db");
const { ok, fail } = require("../utils/respond");
const { requireAuth, requireOwner, myProject } = require("../middleware/auth");
const { requireFields } = require("../middleware/validate");
const { refCode } = require("../utils/tokens");
const { runShape } = require("../seed");
const { comparisonShape } = require("./evals");

const reportShape = (r) => ({ id: r.id, projectId: r.project_id, comparisonId: r.comparison_id,
  reference: r.reference, title: r.title, summary: r.summary, verdict: r.verdict,
  createdBy: r.created_by, createdAt: r.created_at });
const projectShape = (p) => ({ id: p.id, name: p.name, slug: p.slug, team: p.team,
  sector: p.sector, location: p.location, createdAt: p.created_at });

module.exports = [
  ["GET", "/api/v1/dashboard", requireAuth, async (req, res) => {
    const p = myProject(req); if (!p) return fail(res, 404, "NO_PROJECT", "No project is attached to this account");
    const db = getDb();
    const latest = db.prepare("SELECT * FROM runs WHERE project_id = ? ORDER BY id DESC LIMIT 1").get(p.id) || null;
    const best = db.prepare("SELECT * FROM runs WHERE project_id = ? ORDER BY macro_f1 DESC LIMIT 1").get(p.id) || null;
    return ok(res, { project: projectShape(p),
      stats: { sets: db.prepare("SELECT COUNT(*) AS n FROM eval_sets WHERE project_id = ?").get(p.id).n,
        cases: db.prepare("SELECT COUNT(*) AS n FROM eval_cases WHERE project_id = ?").get(p.id).n,
        configs: db.prepare("SELECT COUNT(*) AS n FROM configs WHERE project_id = ?").get(p.id).n,
        runs: db.prepare("SELECT COUNT(*) AS n FROM runs WHERE project_id = ?").get(p.id).n,
        comparisons: db.prepare("SELECT COUNT(*) AS n FROM comparisons WHERE project_id = ?").get(p.id).n,
        regressions: db.prepare("SELECT COUNT(*) AS n FROM comparisons WHERE project_id = ? AND verdict = 'regression'").get(p.id).n },
      latestRun: latest ? runShape(latest) : null,
      bestRun: best ? runShape(best) : null,
      recentRuns: db.prepare("SELECT * FROM runs WHERE project_id = ? ORDER BY id DESC LIMIT 5").all(p.id).map(runShape),
      recentComparisons: db.prepare("SELECT * FROM comparisons WHERE project_id = ? ORDER BY id DESC LIMIT 5").all(p.id).map(comparisonShape) });
  }],
  ["GET", "/api/v1/project", requireAuth, async (req, res) => {
    const p = myProject(req); if (!p) return fail(res, 404, "NO_PROJECT", "No project is attached to this account");
    return ok(res, { project: projectShape(p) });
  }],
  ["PUT", "/api/v1/project", requireOwner, async (req, res) => {
    const p = myProject(req); if (!p) return fail(res, 404, "NO_PROJECT", "No project is attached to this account");
    const db = getDb();
    db.prepare("UPDATE projects SET name = ?, team = ?, sector = ?, location = ? WHERE id = ?")
      .run(req.body.name || p.name, req.body.team ?? p.team, req.body.sector ?? p.sector, req.body.location ?? p.location, p.id);
    return ok(res, { project: projectShape(db.prepare("SELECT * FROM projects WHERE id = ?").get(p.id)) });
  }],
  ["GET", "/api/v1/reports", requireAuth, async (req, res) => {
    const p = myProject(req); if (!p) return fail(res, 404, "NO_PROJECT", "No project is attached to this account");
    const rows = getDb().prepare("SELECT * FROM reports WHERE project_id = ? ORDER BY id DESC").all(p.id);
    return ok(res, { reports: rows.map(reportShape) });
  }],
  ["POST", "/api/v1/reports", requireAuth, async (req, res) => {
    requireFields(req.body, ["comparisonId"]);
    const p = myProject(req); if (!p) return fail(res, 404, "NO_PROJECT", "No project is attached to this account");
    const db = getDb();
    const c = db.prepare("SELECT * FROM comparisons WHERE id = ? AND project_id = ?").get(Number(req.body.comparisonId), p.id);
    if (!c) return fail(res, 404, "COMPARISON_NOT_FOUND", "Comparison not found");
    const b = db.prepare("SELECT * FROM runs WHERE id = ?").get(c.baseline_run_id);
    const cand = db.prepare("SELECT * FROM runs WHERE id = ?").get(c.candidate_run_id);
    const summary = "Baseline " + b.reference + " (accuracy " + b.accuracy + ", macro-F1 " + b.macro_f1 + ") vs candidate " +
      cand.reference + " (accuracy " + cand.accuracy + ", macro-F1 " + cand.macro_f1 + "). Macro-F1 delta " + c.macro_f1_delta +
      ", accuracy delta " + c.accuracy_delta + ": " + c.fixed_count + " cases fixed, " + c.broken_count + " broken, " +
      c.unchanged_count + " unchanged. Verdict: " + c.verdict + " (regression threshold ±0.02 macro-F1).";
    const info = db.prepare(`INSERT INTO reports (project_id, comparison_id, reference, title, summary, verdict, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(p.id, c.id, refCode("RPT"), req.body.title || ("Regression report — " + c.reference), summary, c.verdict, req.user.full_name);
    return ok(res, { report: reportShape(db.prepare("SELECT * FROM reports WHERE id = ?").get(info.lastInsertRowid)) }, 201);
  }],
  ["GET", "/api/v1/notifications", requireAuth, async (req, res) =>
    ok(res, { notifications: getDb().prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50").all(req.user.id) })],
  ["PATCH", "/api/v1/notifications/read", requireAuth, async (req, res) => {
    getDb().prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?").run(req.user.id);
    return ok(res, { markedRead: true });
  }],
];
void requireOwner;
