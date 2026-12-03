"use strict";
// Database layer — SQLite via built-in node:sqlite. Schema also lives in
// ../../database/schema.sql (mirrored here so the server is self-contained).
// One evaluation project (workspace) per owner account; every domain row is
// scoped by project_id and reads for another project's data return 404.
const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const path = require("node:path");
const DB_PATH = process.env.DB_PATH ? path.resolve(process.env.DB_PATH)
  : path.join(__dirname, "..", "data", "evalbench.sqlite");
let db;
function getDb() {
  if (db) return db;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON;");
  migrate(db);
  return db;
}
function migrate(d) {
  d.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT, full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE, phone TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner','staff')),
    project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT, owner_user_id INTEGER REFERENCES users(id),
    name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, team TEXT NOT NULL DEFAULT '',
    sector TEXT NOT NULL DEFAULT '', location TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE TABLE IF NOT EXISTS eval_sets (
    id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    ref TEXT NOT NULL DEFAULT '', name TEXT NOT NULL, task TEXT NOT NULL DEFAULT '',
    labels TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE TABLE IF NOT EXISTS eval_cases (
    id INTEGER PRIMARY KEY AUTOINCREMENT, set_id INTEGER NOT NULL REFERENCES eval_sets(id) ON DELETE CASCADE,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    ref TEXT NOT NULL DEFAULT '', text TEXT NOT NULL, expected_label TEXT NOT NULL,
    expected_output TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE TABLE IF NOT EXISTS configs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'prompt-version', variant TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE TABLE IF NOT EXISTS runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    set_id INTEGER NOT NULL REFERENCES eval_sets(id) ON DELETE CASCADE,
    config_id INTEGER REFERENCES configs(id) ON DELETE SET NULL,
    reference TEXT NOT NULL UNIQUE, name TEXT NOT NULL DEFAULT '',
    total INTEGER NOT NULL DEFAULT 0, correct INTEGER NOT NULL DEFAULT 0,
    accuracy REAL NOT NULL DEFAULT 0, macro_f1 REAL NOT NULL DEFAULT 0,
    created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE TABLE IF NOT EXISTS predictions (
    id INTEGER PRIMARY KEY AUTOINCREMENT, run_id INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
    case_id INTEGER NOT NULL REFERENCES eval_cases(id) ON DELETE CASCADE,
    expected_label TEXT NOT NULL, predicted_label TEXT NOT NULL,
    is_correct INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE TABLE IF NOT EXISTS comparisons (
    id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    baseline_run_id INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
    candidate_run_id INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
    reference TEXT NOT NULL UNIQUE, accuracy_delta REAL NOT NULL DEFAULT 0,
    macro_f1_delta REAL NOT NULL DEFAULT 0, verdict TEXT NOT NULL DEFAULT 'stable',
    fixed_count INTEGER NOT NULL DEFAULT 0, broken_count INTEGER NOT NULL DEFAULT 0,
    unchanged_count INTEGER NOT NULL DEFAULT 0, created_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    comparison_id INTEGER REFERENCES comparisons(id) ON DELETE SET NULL,
    reference TEXT NOT NULL UNIQUE, title TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '',
    verdict TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE INDEX IF NOT EXISTS idx_cases_set ON eval_cases(set_id, id);
  CREATE INDEX IF NOT EXISTS idx_runs_project ON runs(project_id, id);
  CREATE INDEX IF NOT EXISTS idx_preds_run ON predictions(run_id, case_id);
  CREATE INDEX IF NOT EXISTS idx_comps_project ON comparisons(project_id, id);
  `);
}
module.exports = { getDb, DB_PATH };
