"use strict";
/* Live end-to-end tests for EvalBench. Starts the real server against a
   FRESH temporary database and exercises the product over HTTP: accounts,
   the seeded showcase workspace with exact expected values, and labelled
   expected-output cases (EB-01…) whose metrics are computed by hand from
   the fixtures — e.g. the canonical 20-case Ticket Intent run under
   Prompt v1 has accuracy 17/20 = 0.85 and billing TP=5 FP=1 FN=2, so
   P=5/6, R=5/7, F1=10/13. Expected values are written as literal fractions
   here, never copied from engine output.
   Run: node tests/run-tests.js — non-zero exit on failure. */
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const PORT = 4537;
const BASE = "http://127.0.0.1:" + PORT;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "evalbench-test-"));
const DB = path.join(tmp, "test.sqlite");
let passed = 0, failed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; console.log("PASS  " + name + (detail ? " - " + detail : "")); }
  else { failed++; console.log("FAIL  " + name + (detail ? " - " + detail : "")); }
}
async function req(method, p, token, body) {
  const res = await fetch(BASE + p, { method, headers: { "Content-Type": "application/json",
    ...(token ? { Authorization: "Bearer " + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const r4 = (n) => Math.round((n + Number.EPSILON) * 10000) / 10000;
(async () => {
  const server = spawn(process.execPath, [path.join(__dirname, "..", "backend", "src", "server.js")],
    { env: { ...process.env, PORT: String(PORT), DB_PATH: DB }, stdio: "pipe" });
  let up = false;
  for (let i = 0; i < 50 && !up; i++) { try { const r = await fetch(BASE + "/health"); up = r.ok; } catch { await sleep(200); } }
  if (!up) { console.log("FAIL  server did not start"); process.exit(1); }
  try {
    // ---- Seeded showcase workspace: exact expected values ----
    const health = await req("GET", "/health");
    check("health reports 1 project, 2 sets, 32 cases, 3 runs",
      health.json.data.projectsLoaded === 1 && health.json.data.setsLoaded === 2 &&
      health.json.data.casesLoaded === 32 && health.json.data.runsLoaded === 3,
      "sets=" + health.json.data.setsLoaded + ", cases=" + health.json.data.casesLoaded + ", runs=" + health.json.data.runsLoaded);
    const login = await req("POST", "/api/v1/auth/login", null, { email: "owner@signalworksai.co.uk", password: "Owner2026!" });
    check("seeded owner can sign in", login.status === 200, "owner@signalworksai.co.uk");
    const T = login.json.data.token;
    check("wrong password rejected", (await req("POST", "/api/v1/auth/login", null, { email: "owner@signalworksai.co.uk", password: "nope" })).status === 401, "HTTP 401");
    check("runs need sign-in", (await req("GET", "/api/v1/runs")).status === 401, "HTTP 401");
    const dash = (await req("GET", "/api/v1/dashboard", T)).json.data;
    check("dashboard stats: 2 sets, 32 cases, 4 configs, 3 runs, 1 comparison, 0 regressions",
      dash.stats.sets === 2 && dash.stats.cases === 32 && dash.stats.configs === 4 &&
      dash.stats.runs === 3 && dash.stats.comparisons === 1 && dash.stats.regressions === 0,
      JSON.stringify(dash.stats));
    const sets = (await req("GET", "/api/v1/eval-sets", T)).json.data.sets;
    const ticket = sets.find((s) => s.ref === "ticket-intent");
    const sentiment = sets.find((s) => s.ref === "review-sentiment");
    check("ticket set holds 20 cases and sentiment set 12",
      ticket.caseCount === 20 && sentiment.caseCount === 12 && ticket.labels.join(",") === "billing,technical,account",
      "ticket=" + ticket.caseCount + ", sentiment=" + sentiment.caseCount);
    const ticketDetail = (await req("GET", "/api/v1/eval-sets/" + ticket.id, T)).json.data;
    check("ticket set detail lists TKT-01..TKT-20 in order",
      ticketDetail.cases.length === 20 && ticketDetail.cases[0].ref === "TKT-01" && ticketDetail.cases[19].ref === "TKT-20",
      ticketDetail.cases[0].ref + ".." + ticketDetail.cases[19].ref);
    const configs = (await req("GET", "/api/v1/configs", T)).json.data.configs;
    check("four configurations are seeded", configs.length === 4, configs.map((c) => c.variant).join(","));
    const runs = (await req("GET", "/api/v1/runs", T)).json.data.runs;
    const runV1 = runs.find((r) => r.name.includes("Prompt v1"));
    const runV2 = runs.find((r) => r.name.includes("Prompt v2"));
    const runSent = runs.find((r) => r.name.includes("Sentiment"));
    const d1 = (await req("GET", "/api/v1/runs/" + runV1.id, T)).json.data;
    const m1 = d1.metrics;
    const byLabel = Object.fromEntries(m1.perLabel.map((r) => [r.label, r]));
    check("EB-01 canonical run accuracy is exactly 17/20 = 0.85",
      m1.accuracy === 0.85 && m1.correct === 17 && m1.total === 20, "accuracy=" + m1.accuracy + ", correct=" + m1.correct);
    check("EB-02 billing TP=5 FP=1 FN=2 gives P=5/6, R=5/7, F1=10/13",
      byLabel.billing.tp === 5 && byLabel.billing.fp === 1 && byLabel.billing.fn === 2 &&
      byLabel.billing.precision === r4(5 / 6) && byLabel.billing.recall === r4(5 / 7) && byLabel.billing.f1 === r4(10 / 13),
      "P=" + byLabel.billing.precision + ", R=" + byLabel.billing.recall + ", F1=" + byLabel.billing.f1);
    check("EB-03 technical TP=6 FP=1 FN=1 gives P=R=F1=6/7",
      byLabel.technical.tp === 6 && byLabel.technical.fp === 1 && byLabel.technical.fn === 1 &&
      byLabel.technical.precision === r4(6 / 7) && byLabel.technical.recall === r4(6 / 7) && byLabel.technical.f1 === r4(6 / 7),
      "F1=" + byLabel.technical.f1);
    check("EB-04 account TP=6 FP=1 FN=0 gives P=6/7, R=1, F1=12/13",
      byLabel.account.tp === 6 && byLabel.account.fp === 1 && byLabel.account.fn === 0 &&
      byLabel.account.precision === r4(6 / 7) && byLabel.account.recall === 1 && byLabel.account.f1 === r4(12 / 13),
      "F1=" + byLabel.account.f1);
    check("EB-05 macro scores: macro-F1 0.8498, macro-P 0.8492, macro-R 0.8571",
      m1.macroF1 === 0.8498 && m1.macroPrecision === 0.8492 && m1.macroRecall === 0.8571,
      "macroF1=" + m1.macroF1 + ", macroP=" + m1.macroPrecision + ", macroR=" + m1.macroRecall);
    check("EB-06 confusion matrix is billing [5,1,1], technical [1,6,0], account [0,0,6]",
      JSON.stringify(m1.confusion.matrix) === JSON.stringify([[5, 1, 1], [1, 6, 0], [0, 0, 6]]),
      JSON.stringify(m1.confusion.matrix));
    const d2 = (await req("GET", "/api/v1/runs/" + runV2.id, T)).json.data;
    const b2 = Object.fromEntries(d2.metrics.perLabel.map((r) => [r.label, r]));
    check("EB-07 Prompt v2 also scores 0.85 with macro-F1 0.8492 and billing precision 1 (FP=0)",
      d2.metrics.accuracy === 0.85 && d2.metrics.macroF1 === 0.8492 && b2.billing.precision === 1 && b2.billing.fp === 0,
      "macroF1=" + d2.metrics.macroF1 + ", billingP=" + b2.billing.precision);
    const cmps = (await req("GET", "/api/v1/comparisons", T)).json.data.comparisons;
    const cmpDetail = (await req("GET", "/api/v1/comparisons/" + cmps[0].id, T)).json.data;
    check("EB-08 v1 vs v2: macro-F1 delta -0.0006, verdict stable, fixed 2 / broken 2 / unchanged 16",
      cmpDetail.comparison.macroF1Delta === -0.0006 && cmpDetail.comparison.accuracyDelta === 0 &&
      cmpDetail.comparison.verdict === "stable" && cmpDetail.detail.counts.fixed === 2 &&
      cmpDetail.detail.counts.broken === 2 && cmpDetail.detail.counts.unchanged === 16,
      "delta=" + cmpDetail.comparison.macroF1Delta + ", verdict=" + cmpDetail.comparison.verdict);
    check("EB-09 flips are exactly fixed TKT-03,TKT-09 and broken TKT-05,TKT-11",
      cmpDetail.detail.fixed.map((f) => f.caseRef).sort().join(",") === "TKT-03,TKT-09" &&
      cmpDetail.detail.broken.map((f) => f.caseRef).sort().join(",") === "TKT-05,TKT-11",
      "fixed=" + cmpDetail.detail.fixed.map((f) => f.caseRef).join(",") + " broken=" + cmpDetail.detail.broken.map((f) => f.caseRef).join(","));
    const dS = (await req("GET", "/api/v1/runs/" + runSent.id, T)).json.data;
    const sBy = Object.fromEntries(dS.metrics.perLabel.map((r) => [r.label, r]));
    check("EB-10 sentiment run accuracy is 10/12 = 0.8333",
      dS.metrics.accuracy === r4(10 / 12) && dS.metrics.correct === 10, "accuracy=" + dS.metrics.accuracy);
    check("EB-11 sentiment per-label F1: positive 0.75, negative 6/7, neutral 8/9, macro-F1 0.832",
      sBy.positive.f1 === 0.75 && sBy.negative.f1 === r4(6 / 7) && sBy.negative.precision === 1 &&
      sBy.neutral.f1 === r4(8 / 9) && sBy.neutral.precision === 0.8 && dS.metrics.macroF1 === 0.832,
      "macroF1=" + dS.metrics.macroF1);

    // ---- Explicit-prediction runs on the canonical set ----
    const allBillingPreds = ticketDetail.cases.map((c) => ({ caseId: c.id, predictedLabel: "billing" }));
    const runAllBilling = await req("POST", "/api/v1/runs", T, { setId: ticket.id, predictions: allBillingPreds, name: "All-billing predictions" });
    check("run with explicit predictions is created with 201", runAllBilling.status === 201, "HTTP " + runAllBilling.status);
    const ab = runAllBilling.json.data.metrics;
    const abBy = Object.fromEntries(ab.perLabel.map((r) => [r.label, r]));
    check("EB-12 all-billing run: accuracy 7/20 = 0.35, billing P=0.35 R=1 F1=14/27, macro-F1 0.1728",
      ab.accuracy === 0.35 && abBy.billing.precision === 0.35 && abBy.billing.recall === 1 &&
      abBy.billing.f1 === r4(14 / 27) && ab.macroF1 === 0.1728,
      "accuracy=" + ab.accuracy + ", macroF1=" + ab.macroF1);
    const cmpReg = await req("POST", "/api/v1/comparisons", T,
      { baselineRunId: runV1.id, candidateRunId: runAllBilling.json.data.run.id });
    check("EB-13 v1 vs all-billing: verdict regression, macro-F1 delta -0.677, fixed 2 / broken 12 / unchanged 6",
      cmpReg.json.data.comparison.verdict === "regression" && cmpReg.json.data.comparison.macroF1Delta === -0.677 &&
      cmpReg.json.data.comparison.fixedCount === 2 && cmpReg.json.data.comparison.brokenCount === 12 &&
      cmpReg.json.data.comparison.unchangedCount === 6,
      "delta=" + cmpReg.json.data.comparison.macroF1Delta + ", verdict=" + cmpReg.json.data.comparison.verdict);
    const perfectPreds = ticketDetail.cases.map((c) => ({ caseId: c.id, predictedLabel: c.expectedLabel }));
    const runPerfect = await req("POST", "/api/v1/runs", T, { setId: ticket.id, predictions: perfectPreds, name: "Perfect predictions" });
    check("EB-14 perfect run scores accuracy 1 and macro-F1 1",
      runPerfect.json.data.metrics.accuracy === 1 && runPerfect.json.data.metrics.macroF1 === 1,
      "accuracy=" + runPerfect.json.data.metrics.accuracy);
    const cmpImp = await req("POST", "/api/v1/comparisons", T,
      { baselineRunId: runV1.id, candidateRunId: runPerfect.json.data.run.id });
    check("EB-15 v1 vs perfect: verdict improvement, macro-F1 delta +0.1502, fixed 3 / broken 0",
      cmpImp.json.data.comparison.verdict === "improvement" && cmpImp.json.data.comparison.macroF1Delta === 0.1502 &&
      cmpImp.json.data.comparison.fixedCount === 3 && cmpImp.json.data.comparison.brokenCount === 0,
      "delta=" + cmpImp.json.data.comparison.macroF1Delta);
    check("comparing a run with itself is a 400",
      (await req("POST", "/api/v1/comparisons", T, { baselineRunId: runV1.id, candidateRunId: runV1.id })).status === 400, "HTTP 400");
    check("comparing runs from different sets is a 400",
      (await req("POST", "/api/v1/comparisons", T, { baselineRunId: runV1.id, candidateRunId: runSent.id })).status === 400, "HTTP 400");
    check("a predicted label outside the set's labels is a 400",
      (await req("POST", "/api/v1/runs", T, { setId: ticket.id, predictions: [{ caseId: ticketDetail.cases[0].id, predictedLabel: "nonsense" }] })).status === 400, "HTTP 400 BAD_LABEL");

    // ---- Accounts, scoping, roles ----
    const staffLogin = await req("POST", "/api/v1/auth/login", null, { email: "team@signalworksai.co.uk", password: "Team2026!" });
    const ST = staffLogin.json.data.token;
    check("staff cannot update the project profile (owner only)",
      (await req("PUT", "/api/v1/project", ST, { name: "Nope" })).status === 403, "HTTP 403");
    const reg = await req("POST", "/api/v1/auth/register", null,
      { fullName: "Fixture Owner", email: "fixtures@example.co.uk", password: "Owner2026!", projectName: "Fixture Eval Lab" });
    const TA = reg.json.data.token;
    check("register creates an owner with an empty workspace", reg.status === 201 && !!TA, "HTTP " + reg.status);
    check("duplicate email rejected", (await req("POST", "/api/v1/auth/register", null,
      { fullName: "Copy", email: "fixtures@example.co.uk", password: "Owner2026!", projectName: "Copy Lab" })).status === 409, "HTTP 409 EMAIL_TAKEN");
    check("another project cannot read the seeded set", (await req("GET", "/api/v1/eval-sets/" + ticket.id, TA)).status === 404, "HTTP 404");
    check("another project cannot read the seeded run", (await req("GET", "/api/v1/runs/" + runV1.id, TA)).status === 404, "HTTP 404");
    check("unknown set is 404", (await req("GET", "/api/v1/eval-sets/99999", T)).status === 404, "HTTP 404");
    check("unknown run is 404", (await req("GET", "/api/v1/runs/99999", T)).status === 404, "HTTP 404");
    check("unknown config is 404", (await req("GET", "/api/v1/configs/99999", T)).status === 404, "HTTP 404");

    // ---- New workspace: keyword-classifier run with hand-computed outcome ----
    const newSet = await req("POST", "/api/v1/eval-sets", TA, { name: "Keyword Fixture Set", labels: ["billing", "technical", "account"],
      task: "Keyword classifier fixture",
      cases: [
        { ref: "KW-01", text: "invoice and payment problem with my bill", expectedLabel: "billing" },
        { ref: "KW-02", text: "app crashes with error on loading screen", expectedLabel: "technical" },
        { ref: "KW-03", text: "change the email on my account profile", expectedLabel: "account" },
        { ref: "KW-04", text: "please help with this thing", expectedLabel: "billing" },
      ] });
    check("new set with inline cases is created with 201", newSet.status === 201 && newSet.json.data.set.caseCount === 4, "HTTP " + newSet.status);
    const kwSetId = newSet.json.data.set.id;
    const kwCfg = await req("POST", "/api/v1/configs", TA, { name: "Keyword classifier — local", kind: "local-classifier", variant: "keyword-v1" });
    check("new configuration is created with 201", kwCfg.status === 201, "HTTP " + kwCfg.status);
    const kwRun = await req("POST", "/api/v1/runs", TA, { setId: kwSetId, configId: kwCfg.json.data.config.id });
    const kwDetail = (await req("GET", "/api/v1/runs/" + kwRun.json.data.run.id, TA)).json.data;
    check("EB-16 keyword run predicts billing, technical, account, account (zero-score fallback to last label)",
      kwDetail.cases.map((c) => c.predicted).join(",") === "billing,technical,account,account",
      kwDetail.cases.map((c) => c.predicted).join(","));
    check("EB-17 keyword run accuracy is exactly 3/4 = 0.75",
      kwRun.json.data.metrics.accuracy === 0.75 && kwRun.json.data.metrics.correct === 3,
      "accuracy=" + kwRun.json.data.metrics.accuracy);
    check("adding a case with a label outside the set is a 400",
      (await req("POST", "/api/v1/eval-sets/" + kwSetId + "/cases", TA, { text: "x", expectedLabel: "other" })).status === 400, "HTTP 400");
    const added = await req("POST", "/api/v1/eval-sets/" + kwSetId + "/cases", TA, { text: "refund my payment please", expectedLabel: "billing" });
    check("adding a valid case returns 201", added.status === 201 && added.json.data.case.expectedLabel === "billing", "HTTP " + added.status);
    const emptySet = await req("POST", "/api/v1/eval-sets", TA, { name: "Empty Set", labels: ["yes", "no"] });
    check("running an empty set is a 400",
      (await req("POST", "/api/v1/runs", TA, { setId: emptySet.json.data.set.id })).status === 400, "HTTP 400 NO_CASES");
    check("a set with fewer than two labels is a 400",
      (await req("POST", "/api/v1/eval-sets", TA, { name: "One Label", labels: ["only"] })).status === 400, "HTTP 400");

    // ---- Reports, project, notifications ----
    const rep = await req("POST", "/api/v1/reports", T, { comparisonId: cmpReg.json.data.comparison.id });
    check("report from a comparison is created with 201 and carries the regression verdict",
      rep.status === 201 && rep.json.data.report.verdict === "regression", "HTTP " + rep.status);
    const reports = (await req("GET", "/api/v1/reports", T)).json.data.reports;
    check("reports list holds the seeded report plus the new one", reports.length >= 2, "count=" + reports.length);
    const proj = (await req("GET", "/api/v1/project", T)).json.data.project;
    check("project profile is the SignalWorks AI workspace in Ancoats",
      proj.team === "SignalWorks AI" && proj.location === "Ancoats, Manchester", proj.team + " · " + proj.location);
    const upd = await req("PUT", "/api/v1/project", T, { sector: "AI consultancy & evaluation" });
    check("owner can update the project profile", upd.status === 200 && upd.json.data.project.sector === "AI consultancy & evaluation", "HTTP " + upd.status);
    const notes = (await req("GET", "/api/v1/notifications", T)).json.data.notifications;
    check("seeded notifications are present", notes.length >= 2, "count=" + notes.length);
    check("marking notifications read succeeds",
      (await req("PATCH", "/api/v1/notifications/read", T)).json.data.markedRead === true, "markedRead=true");
    const me = (await req("GET", "/api/v1/auth/me", T)).json.data.user;
    check("signed-in profile is Maya Patel", me.fullName === "Maya Patel" && me.role === "owner", me.fullName);
    check("logout succeeds", (await req("POST", "/api/v1/auth/logout", T)).json.data.signedOut === true, "signedOut=true");
  } catch (err) {
    failed++; console.log("FAIL  unexpected error - " + (err && err.stack || err));
  } finally {
    server.kill();
    await new Promise((r) => server.once("exit", r));
    try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {}
  }
  console.log("\n" + passed + " passed, " + failed + " failed");
  process.exit(failed ? 1 : 0);
})();
