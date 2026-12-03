"use strict";
// Seeds EvalBench on first start (idempotent): the showcase team
// (SignalWorks AI, Ancoats, Manchester), its owner and staff accounts, two
// labelled evaluation sets (32 cases), four run configurations, three
// completed runs produced by the real engine (seeded predictions for the
// prompt variants, so metrics reconcile by hand), one run comparison, a
// summary report and notifications. createProject() is also used by
// registration, so a new account gets its own empty evaluation workspace.
const { getDb } = require("./db");
const { PRODUCT, PROJECT, SETS, CONFIGS, SEEDED_PREDICTIONS } = require("./seed-data");
const { computeMetrics, compareRuns, predictLabel } = require("./ai/engine");
const { hashPassword, refCode } = require("./utils/tokens");

function slugify(s) {
  return String(s || "my-project").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "my-project";
}
function uniqueSlug(db, base) {
  let slug = base, n = 2;
  while (db.prepare("SELECT id FROM projects WHERE slug = ?").get(slug)) slug = base + "-" + (n++);
  return slug;
}
function createProject(db, ownerUserId, fields) {
  const info = db.prepare(`INSERT INTO projects (owner_user_id, name, slug, team, sector, location)
    VALUES (?, ?, ?, ?, ?, ?)`)
    .run(ownerUserId, fields.name, uniqueSlug(db, slugify(fields.slug || fields.name)),
      fields.team || "", fields.sector || "", fields.location || "");
  const projectId = info.lastInsertRowid;
  db.prepare("UPDATE users SET project_id = ? WHERE id = ?").run(projectId, ownerUserId);
  return db.prepare("SELECT * FROM projects WHERE id = ?").get(projectId);
}
function setShape(s) {
  return { id: s.id, projectId: s.project_id, ref: s.ref, name: s.name, task: s.task,
    labels: JSON.parse(s.labels || "[]"), createdAt: s.created_at };
}
function insertSet(db, projectId, def) {
  const info = db.prepare("INSERT INTO eval_sets (project_id, ref, name, task, labels) VALUES (?, ?, ?, ?, ?)")
    .run(projectId, def.ref || "", def.name, def.task || "", JSON.stringify(def.labels));
  const setId = info.lastInsertRowid;
  const ins = db.prepare(`INSERT INTO eval_cases (set_id, project_id, ref, text, expected_label, expected_output)
    VALUES (?, ?, ?, ?, ?, ?)`);
  for (const c of def.cases || []) {
    const [ref, text, expected] = Array.isArray(c) ? c : [c.ref || "", c.text, c.expectedLabel];
    ins.run(setId, projectId, ref, text, expected, c.expectedOutput || "");
  }
  return db.prepare("SELECT * FROM eval_sets WHERE id = ?").get(setId);
}
function casesOf(db, setId) {
  return db.prepare("SELECT * FROM eval_cases WHERE set_id = ? ORDER BY id").all(setId);
}
function runShape(r) {
  return { id: r.id, projectId: r.project_id, setId: r.set_id, configId: r.config_id,
    reference: r.reference, name: r.name, total: r.total, correct: r.correct,
    accuracy: r.accuracy, macroF1: r.macro_f1, createdBy: r.created_by, createdAt: r.created_at };
}
// Execute a run: resolve one predicted label per case — explicit prediction
// first, then the seeded prediction map for the config variant, then the
// engine's documented keyword classifier — and persist predictions plus the
// engine's headline metrics on the run row.
function executeRun(db, project, set, config, explicit, createdBy, name) {
  const labels = JSON.parse(set.labels || "[]");
  const cases = casesOf(db, set.id);
  if (cases.length === 0) { const e = new Error("Evaluation set has no cases"); e.status = 400; e.code = "NO_CASES"; throw e; }
  const pairs = cases.map((c) => {
    let predicted;
    if (explicit && explicit.has(c.id)) predicted = explicit.get(c.id);
    else if (config && SEEDED_PREDICTIONS[config.variant + ":" + c.ref]) predicted = SEEDED_PREDICTIONS[config.variant + ":" + c.ref];
    else predicted = predictLabel(c.text, labels).predictedLabel;
    if (!labels.includes(predicted)) {
      const e = new Error("Predicted label '" + predicted + "' is not in the set's labels");
      e.status = 400; e.code = "BAD_LABEL"; throw e;
    }
    return { caseId: c.id, caseRef: c.ref, text: c.text, expected: c.expected_label, predicted };
  });
  const metrics = computeMetrics(pairs.map((p) => ({ expected: p.expected, predicted: p.predicted })), labels);
  const reference = refCode("RUN");
  const info = db.prepare(`INSERT INTO runs (project_id, set_id, config_id, reference, name, total, correct, accuracy, macro_f1, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(project.id, set.id, config ? config.id : null, reference,
      name || ((config ? config.name : "Run") + " on " + set.name),
      metrics.total, metrics.correct, metrics.accuracy, metrics.macroF1, createdBy || "");
  const runId = info.lastInsertRowid;
  const ins = db.prepare(`INSERT INTO predictions (run_id, case_id, expected_label, predicted_label, is_correct)
    VALUES (?, ?, ?, ?, ?)`);
  for (const p of pairs) ins.run(runId, p.caseId, p.expected, p.predicted, p.expected === p.predicted ? 1 : 0);
  return { run: db.prepare("SELECT * FROM runs WHERE id = ?").get(runId), metrics, pairs };
}
function pairsOf(db, runId) {
  return db.prepare(`SELECT p.*, c.ref AS case_ref, c.text AS case_text FROM predictions p
    JOIN eval_cases c ON c.id = p.case_id WHERE p.run_id = ? ORDER BY p.case_id`).all(runId)
    .map((r) => ({ caseId: r.case_id, caseRef: r.case_ref, text: r.case_text,
      expected: r.expected_label, predicted: r.predicted_label }));
}
function metricsOf(db, run) {
  const set = db.prepare("SELECT * FROM eval_sets WHERE id = ?").get(run.set_id);
  const labels = JSON.parse(set.labels || "[]");
  return computeMetrics(pairsOf(db, run.id).map((p) => ({ expected: p.expected, predicted: p.predicted })), labels);
}
// Persist a comparison between two runs of the same set, using the engine.
function createComparison(db, project, baseline, candidate, createdBy) {
  const bM = metricsOf(db, baseline), cM = metricsOf(db, candidate);
  const cmp = compareRuns(pairsOf(db, baseline.id), pairsOf(db, candidate.id), bM, cM);
  const info = db.prepare(`INSERT INTO comparisons (project_id, baseline_run_id, candidate_run_id, reference,
      accuracy_delta, macro_f1_delta, verdict, fixed_count, broken_count, unchanged_count, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(project.id, baseline.id, candidate.id, refCode("CMP"), cmp.accuracyDelta, cmp.macroF1Delta,
      cmp.verdict, cmp.counts.fixed, cmp.counts.broken, cmp.counts.unchanged, createdBy || "");
  return { comparison: db.prepare("SELECT * FROM comparisons WHERE id = ?").get(info.lastInsertRowid), detail: cmp, baselineMetrics: bM, candidateMetrics: cM };
}
function seed() {
  const db = getDb();
  if (db.prepare("SELECT COUNT(*) AS n FROM users").get().n > 0) return;
  const owner = db.prepare("INSERT INTO users (full_name, email, role, password_hash) VALUES (?, ?, 'owner', ?)")
    .run(PRODUCT.ownerName, PRODUCT.ownerEmail, hashPassword(PRODUCT.ownerPassword));
  const ownerId = owner.lastInsertRowid;
  const project = createProject(db, ownerId, PROJECT);
  const pid = project.id;
  db.prepare("INSERT INTO users (full_name, email, role, project_id, password_hash) VALUES (?, ?, 'staff', ?, ?)")
    .run(PRODUCT.staffName, PRODUCT.staffEmail, pid, hashPassword(PRODUCT.staffPassword));
  const sets = SETS.map((s) => insertSet(db, pid, s));
  const configs = CONFIGS.map((c) => {
    const info = db.prepare("INSERT INTO configs (project_id, name, kind, variant, description) VALUES (?, ?, ?, ?, ?)")
      .run(pid, c.name, c.kind, c.variant, c.description);
    return db.prepare("SELECT * FROM configs WHERE id = ?").get(info.lastInsertRowid);
  });
  const run1 = executeRun(db, project, sets[0], configs[0], null, PRODUCT.ownerName);
  const run2 = executeRun(db, project, sets[0], configs[1], null, PRODUCT.ownerName);
  executeRun(db, project, sets[1], configs[2], null, PRODUCT.ownerName);
  const { comparison, detail } = createComparison(db, project, run1.run, run2.run, PRODUCT.ownerName);
  db.prepare(`INSERT INTO reports (project_id, comparison_id, reference, title, summary, verdict, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(pid, comparison.id, refCode("RPT"), "Regression report — Prompt v1 vs Prompt v2 (Ticket Intent)",
      "Prompt v2 holds accuracy at 0.85 and macro-F1 at 0.8492 (delta -0.0006 vs Prompt v1), fixing " +
      detail.counts.fixed + " cases and breaking " + detail.counts.broken +
      ". Verdict: stable — no regression beyond the 0.02 macro-F1 threshold.",
      comparison.verdict, PRODUCT.ownerName);
  db.prepare("INSERT INTO notifications (user_id, type, title, body) VALUES (?, 'run', ?, ?)")
    .run(ownerId, "Run " + run1.run.reference + " complete",
      "Prompt v1 scored accuracy 0.85 and macro-F1 0.8498 on the 20-case Ticket Intent set.");
  db.prepare("INSERT INTO notifications (user_id, type, title, body) VALUES (?, 'system', ?, ?)")
    .run(ownerId, "Welcome to EvalBench", "Your Ticket Intent and Review Sentiment evaluation sets are ready to run.");
}
module.exports = { seed, createProject, slugify, insertSet, setShape, casesOf, executeRun, pairsOf, metricsOf, createComparison, runShape };
