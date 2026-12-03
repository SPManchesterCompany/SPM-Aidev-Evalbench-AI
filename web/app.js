"use strict";
/* EvalBench console — hash-routed SPA, every view backed by the real API. */
const app = document.getElementById("app");
let token = localStorage.getItem("evalbench_token") || "";
let me = null;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
async function api(method, path, body) {
  const res = await fetch(path, { method, headers: { "Content-Type": "application/json",
    ...(token ? { Authorization: "Bearer " + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json.error && json.error.message) || ("HTTP " + res.status));
  return json.data;
}
const pct = (n) => (Math.round(Number(n) * 10000) / 10000).toString();
function statsGrid(items) {
  return '<div class="grid">' + items.map(([v, l]) =>
    '<div class="stat"><div class="v">' + esc(v) + '</div><div class="l">' + esc(l) + "</div></div>").join("") + "</div>";
}
function runsTable(runs) {
  return "<table><tr><th>Reference</th><th>Run</th><th>Cases</th><th>Correct</th><th>Accuracy</th><th>Macro-F1</th></tr>" +
    runs.map((r) => '<tr><td class="mono"><a href="#/run/' + r.id + '">' + esc(r.reference) + "</a></td><td>" + esc(r.name) +
      "</td><td>" + r.total + "</td><td>" + r.correct + "</td><td>" + pct(r.accuracy) + "</td><td>" + pct(r.macroF1) + "</td></tr>").join("") + "</table>";
}
function verdictPill(v) {
  return '<span class="pill ' + (v === "regression" ? "bad" : v === "improvement" ? "good" : "warn") + '">' + esc(v) + "</span>";
}

async function viewDashboard() {
  const d = await api("GET", "/api/v1/dashboard");
  app.innerHTML = "<h1>" + esc(d.project.team || d.project.name) + "</h1>" +
    '<div class="card hero"><div class="big">' + (d.bestRun ? pct(d.bestRun.macroF1) : "—") + '</div>' +
    "<div>Best macro-F1 so far" + (d.bestRun ? " — " + esc(d.bestRun.name) + " (" + esc(d.bestRun.reference) + ")" : "") + "</div>" +
    '<p class="mono" style="font-size:12.5px;color:#cbd5e1">' + esc(d.project.name) + " · " + esc(d.project.location) + "</p></div>" +
    statsGrid([[d.stats.sets, "Evaluation sets"], [d.stats.cases, "Labelled cases"], [d.stats.runs, "Runs executed"],
      [d.stats.comparisons, "Comparisons"], [d.stats.regressions, "Regressions caught"]]) +
    "<h2>Recent runs</h2><div class='card'>" + (d.recentRuns.length ? runsTable(d.recentRuns) : "No runs yet.") + "</div>" +
    "<h2>Recent comparisons</h2><div class='card'>" + (d.recentComparisons.length
      ? d.recentComparisons.map((c) => "<p>" + verdictPill(c.verdict) + ' <span class="mono">' + esc(c.reference) + "</span> macro-F1 delta " + pct(c.macroF1Delta) + " · fixed " + c.fixedCount + " · broken " + c.brokenCount + "</p>").join("")
      : "No comparisons yet.") + "</div>";
}
async function viewSets() {
  const d = await api("GET", "/api/v1/eval-sets");
  app.innerHTML = "<h1>Evaluation Sets</h1><div class='card'><table><tr><th>Set</th><th>Task</th><th>Labels</th><th>Cases</th><th>Runs</th></tr>" +
    d.sets.map((s) => '<tr><td><a href="#/set/' + s.id + '">' + esc(s.name) + "</a></td><td>" + esc(s.task) + "</td><td>" +
      s.labels.map((l) => '<span class="pill">' + esc(l) + "</span>").join(" ") + "</td><td>" + s.caseCount + "</td><td>" + s.runCount + "</td></tr>").join("") + "</table></div>" +
    '<div class="card"><h3>New evaluation set</h3><label>Name</label><input id="ns-name">' +
    '<label>Labels (comma separated)</label><input id="ns-labels" placeholder="billing, technical, account">' +
    '<label>Task</label><input id="ns-task"><button class="accent" id="ns-add">Create set</button></div>';
  document.getElementById("ns-add").onclick = async () => {
    await api("POST", "/api/v1/eval-sets", { name: document.getElementById("ns-name").value,
      labels: document.getElementById("ns-labels").value.split(",").map((x) => x.trim()).filter(Boolean),
      task: document.getElementById("ns-task").value });
    viewSets();
  };
}
async function viewSet(id) {
  const d = await api("GET", "/api/v1/eval-sets/" + id);
  app.innerHTML = "<h1>" + esc(d.set.name) + "</h1><p class='muted'>" + esc(d.set.task) + "</p>" +
    "<p>" + d.set.labels.map((l) => '<span class="pill">' + esc(l) + "</span>").join(" ") + "</p>" +
    "<div class='card'><table><tr><th>Ref</th><th>Case text</th><th>Expected label</th></tr>" +
    d.cases.map((c) => "<tr><td class='mono'>" + esc(c.ref) + "</td><td>" + esc(c.text) + "</td><td>" + esc(c.expectedLabel) + "</td></tr>").join("") + "</table></div>" +
    '<div class="card"><h3>Add a case</h3><label>Text</label><input id="nc-text"><label>Expected label</label>' +
    '<select id="nc-label">' + d.set.labels.map((l) => "<option>" + esc(l) + "</option>").join("") + "</select>" +
    '<button class="accent" id="nc-add">Add case</button></div>';
  document.getElementById("nc-add").onclick = async () => {
    await api("POST", "/api/v1/eval-sets/" + id + "/cases", { text: document.getElementById("nc-text").value,
      expectedLabel: document.getElementById("nc-label").value });
    viewSet(id);
  };
}
async function viewConfigs() {
  const d = await api("GET", "/api/v1/configs");
  app.innerHTML = "<h1>Configurations</h1><p class='muted'>A configuration is the thing under test: a prompt version or a local classifier variant. Runs pin a configuration to a set so results stay comparable.</p>" +
    "<div class='card'><table><tr><th>Configuration</th><th>Kind</th><th>Variant</th><th>Description</th></tr>" +
    d.configs.map((c) => "<tr><td>" + esc(c.name) + "</td><td>" + esc(c.kind) + "</td><td class='mono'>" + esc(c.variant) + "</td><td>" + esc(c.description) + "</td></tr>").join("") + "</table></div>" +
    '<div class="card"><h3>New configuration</h3><label>Name</label><input id="cf-name"><label>Variant key</label><input id="cf-variant">' +
    '<label>Description</label><input id="cf-desc"><button class="accent" id="cf-add">Create configuration</button></div>';
  document.getElementById("cf-add").onclick = async () => {
    await api("POST", "/api/v1/configs", { name: document.getElementById("cf-name").value,
      variant: document.getElementById("cf-variant").value, description: document.getElementById("cf-desc").value });
    viewConfigs();
  };
}
async function viewRuns() {
  const d = await api("GET", "/api/v1/runs");
  const sets = (await api("GET", "/api/v1/eval-sets")).sets;
  const cfgs = (await api("GET", "/api/v1/configs")).configs;
  app.innerHTML = "<h1>Runs</h1><div class='card'>" + (d.runs.length ? runsTable(d.runs) : "No runs yet.") + "</div>" +
    '<div class="card"><h3>Execute a run</h3><label>Evaluation set</label><select id="rn-set">' +
    sets.map((s) => '<option value="' + s.id + '">' + esc(s.name) + "</option>").join("") + "</select>" +
    '<label>Configuration</label><select id="rn-cfg">' + cfgs.map((c) => '<option value="' + c.id + '">' + esc(c.name) + "</option>").join("") + "</select>" +
    '<button class="accent" id="rn-go">Run evaluation</button><p class="muted">Predictions resolve per case: explicit predictions if supplied, then the seeded prediction map for the variant, then the documented keyword classifier.</p></div>';
  document.getElementById("rn-go").onclick = async () => {
    const r = await api("POST", "/api/v1/runs", { setId: Number(document.getElementById("rn-set").value),
      configId: Number(document.getElementById("rn-cfg").value) });
    location.hash = "#/run/" + r.run.id;
  };
}
async function viewRun(id) {
  const d = await api("GET", "/api/v1/runs/" + id);
  const m = d.metrics;
  const head = "<tr><th>expected \\ predicted</th>" + m.confusion.labels.map((l) => "<th>" + esc(l) + "</th>").join("") + "</tr>";
  const rows = m.confusion.matrix.map((row, i) => "<tr><th>" + esc(m.confusion.labels[i]) + "</th>" +
    row.map((v, j) => '<td class="' + (i === j ? "hit" : "") + '">' + v + "</td>").join("") + "</tr>").join("");
  app.innerHTML = "<h1>" + esc(d.run.name) + "</h1><p class='mono muted'>" + esc(d.run.reference) + " · " + esc(d.set.name) + "</p>" +
    statsGrid([[pct(m.accuracy), "Accuracy (" + m.correct + "/" + m.total + ")"], [pct(m.macroF1), "Macro-F1"],
      [pct(m.macroPrecision), "Macro precision"], [pct(m.macroRecall), "Macro recall"]]) +
    "<h2>Per-label metrics</h2><div class='card'><table><tr><th>Label</th><th>TP</th><th>FP</th><th>FN</th><th>Precision</th><th>Recall</th><th>F1</th></tr>" +
    m.perLabel.map((r) => "<tr><td>" + esc(r.label) + "</td><td>" + r.tp + "</td><td>" + r.fp + "</td><td>" + r.fn + "</td><td>" +
      pct(r.precision) + "</td><td>" + pct(r.recall) + "</td><td>" + pct(r.f1) + "</td></tr>").join("") + "</table></div>" +
    "<h2>Confusion matrix</h2><div class='card'><table class='matrix'>" + head + rows + "</table></div>" +
    "<h2>Per-case results</h2><div class='card'><table><tr><th>Ref</th><th>Text</th><th>Expected</th><th>Predicted</th><th>Result</th></tr>" +
    d.cases.map((c) => "<tr><td class='mono'>" + esc(c.caseRef) + "</td><td>" + esc(c.text) + "</td><td>" + esc(c.expected) + "</td><td>" +
      esc(c.predicted) + '</td><td class="' + (c.isCorrect ? "right" : "wrong") + '">' + (c.isCorrect ? "correct" : "wrong") + "</td></tr>").join("") + "</table></div>";
}
async function viewCompare() {
  const runs = (await api("GET", "/api/v1/runs")).runs;
  const opts = runs.map((r) => '<option value="' + r.id + '">' + esc(r.reference) + " — " + esc(r.name) + " (macro-F1 " + pct(r.macroF1) + ")</option>").join("");
  app.innerHTML = "<h1>Compare Runs</h1><div class='card'><p class='muted'>Pick a baseline and a candidate run on the same set. EvalBench reports metric deltas, the per-case flips (fixed / broken / unchanged) and a verdict: regression when macro-F1 drops by more than 0.02, improvement when it rises by more than 0.02, otherwise stable.</p>" +
    '<label>Baseline run</label><select id="cm-base">' + opts + '</select><label>Candidate run</label><select id="cm-cand">' + opts + "</select>" +
    '<button class="accent" id="cm-go">Compare runs</button><div id="cm-out" style="margin-top:14px"></div></div>';
  document.getElementById("cm-go").onclick = async () => {
    try {
      const d = await api("POST", "/api/v1/comparisons", { baselineRunId: Number(document.getElementById("cm-base").value),
        candidateRunId: Number(document.getElementById("cm-cand").value) });
      document.getElementById("cm-out").innerHTML = verdictPill(d.comparison.verdict) +
        " macro-F1 delta " + pct(d.comparison.macroF1Delta) + " · accuracy delta " + pct(d.comparison.accuracyDelta) +
        " · fixed " + d.comparison.fixedCount + " · broken " + d.comparison.brokenCount + " · unchanged " + d.comparison.unchangedCount +
        ' — <a href="#/comparisons">open in Comparisons</a>';
    } catch (e) { document.getElementById("cm-out").innerHTML = '<div class="err">' + esc(e.message) + "</div>"; }
  };
}
async function viewComparisons() {
  const d = await api("GET", "/api/v1/comparisons");
  let detail = "";
  if (d.comparisons.length) {
    const full = await api("GET", "/api/v1/comparisons/" + d.comparisons[0].id);
    const flips = [...full.detail.fixed.map((f) => ["fixed", f]), ...full.detail.broken.map((f) => ["broken", f])];
    detail = "<h2>Latest comparison flips — " + esc(full.comparison.reference) + "</h2><div class='card'>" +
      (flips.length ? "<table><tr><th>Change</th><th>Case</th><th>Expected</th><th>Baseline</th><th>Candidate</th></tr>" +
        flips.map(([k, f]) => "<tr><td class='" + (k === "fixed" ? "right" : "wrong") + "'>" + k + "</td><td class='mono'>" + esc(f.caseRef) +
          "</td><td>" + esc(f.expected) + "</td><td>" + esc(f.baselinePredicted) + "</td><td>" + esc(f.candidatePredicted) + "</td></tr>").join("") + "</table>"
        : "No flips — both runs agree on every case outcome.") + "</div>";
  }
  app.innerHTML = "<h1>Comparisons</h1><div class='card'><table><tr><th>Reference</th><th>Verdict</th><th>Accuracy Δ</th><th>Macro-F1 Δ</th><th>Fixed</th><th>Broken</th><th>Unchanged</th></tr>" +
    d.comparisons.map((c) => "<tr><td class='mono'>" + esc(c.reference) + "</td><td>" + verdictPill(c.verdict) + "</td><td>" + pct(c.accuracyDelta) +
      "</td><td>" + pct(c.macroF1Delta) + "</td><td>" + c.fixedCount + "</td><td>" + c.brokenCount + "</td><td>" + c.unchangedCount + "</td></tr>").join("") + "</table></div>" + detail;
}
async function viewReports() {
  const d = await api("GET", "/api/v1/reports");
  const cmps = (await api("GET", "/api/v1/comparisons")).comparisons;
  app.innerHTML = "<h1>Reports</h1>" + d.reports.map((r) => '<div class="card"><span class="pill">' + esc(r.reference) + "</span> " +
    verdictPill(r.verdict) + "<h3>" + esc(r.title) + "</h3><p class='muted'>" + esc(r.summary) + "</p></div>").join("") +
    '<div class="card"><h3>Write a report from a comparison</h3><label>Comparison</label><select id="rp-cmp">' +
    cmps.map((c) => '<option value="' + c.id + '">' + esc(c.reference) + " — " + esc(c.verdict) + "</option>").join("") +
    '</select><button class="accent" id="rp-go">Create report</button></div>';
  document.getElementById("rp-go").onclick = async () => {
    await api("POST", "/api/v1/reports", { comparisonId: Number(document.getElementById("rp-cmp").value) });
    viewReports();
  };
}
async function viewHelp() {
  const p = (await api("GET", "/api/v1/project")).project;
  const notes = (await api("GET", "/api/v1/notifications")).notifications;
  app.innerHTML = "<h1>Settings &amp; Help</h1><div class='card'><h3>Project</h3>" +
    '<label>Workspace name</label><input id="pj-name" value="' + esc(p.name) + '">' +
    '<label>Team</label><input id="pj-team" value="' + esc(p.team) + '">' +
    '<label>Location</label><input id="pj-loc" value="' + esc(p.location) + '">' +
    '<button class="accent" id="pj-save">Save project</button></div>' +
    "<div class='card'><h3>How the metrics work</h3><p class='muted'>For each label: precision = TP ÷ (TP + FP), recall = TP ÷ (TP + FN), F1 = 2PR ÷ (P + R). Accuracy = correct ÷ total. Macro scores are the unweighted mean across all labels in the set. A comparison is a regression when macro-F1 falls by more than 0.02. All figures are rounded to 4 decimal places and every response carries the TP/FP/FN counts behind it.</p>" +
    "<p class='muted'>EvalBench ships with seeded local datasets for fictional Manchester teams so every workflow runs offline. In a production engagement the same run interface connects to hosted model APIs (OpenAI, Anthropic, Google, Azure OpenAI) — see the PRD backlog.</p></div>" +
    "<div class='card'><h3>Notifications</h3>" + notes.map((n) => "<p><strong>" + esc(n.title) + "</strong><br><span class='muted'>" + esc(n.body) + "</span></p>").join("") +
    '<button id="nt-read">Mark all read</button></div>';
  document.getElementById("pj-save").onclick = async () => {
    await api("PUT", "/api/v1/project", { name: document.getElementById("pj-name").value,
      team: document.getElementById("pj-team").value, location: document.getElementById("pj-loc").value });
    alert("Project saved");
  };
  document.getElementById("nt-read").onclick = async () => { await api("PATCH", "/api/v1/notifications/read"); viewHelp(); };
}
function viewLogin() {
  app.innerHTML = "<h1>Sign in to EvalBench</h1><div class='card' style='max-width:520px'>" +
    '<label>Email</label><input id="li-email" value="owner@signalworksai.co.uk">' +
    '<label>Password</label><input id="li-pass" type="password" value="Owner2026!">' +
    '<div id="li-err"></div><button class="accent" id="li-go">Sign in</button>' +
    "<p class='muted'>Seeded showcase account for the SignalWorks AI workspace. Register a new account below for an empty workspace.</p>" +
    '<label>Full name</label><input id="rg-name"><label>Workspace name</label><input id="rg-proj">' +
    '<label>Email</label><input id="rg-email"><label>Password (8+ characters)</label><input id="rg-pass" type="password">' +
    '<button id="rg-go">Register</button></div>';
  document.getElementById("li-go").onclick = async () => {
    try {
      const d = await api("POST", "/api/v1/auth/login", { email: document.getElementById("li-email").value, password: document.getElementById("li-pass").value });
      token = d.token; localStorage.setItem("evalbench_token", token); route();
    } catch (e) { document.getElementById("li-err").innerHTML = '<div class="err">' + esc(e.message) + "</div>"; }
  };
  document.getElementById("rg-go").onclick = async () => {
    try {
      const d = await api("POST", "/api/v1/auth/register", { fullName: document.getElementById("rg-name").value,
        projectName: document.getElementById("rg-proj").value, email: document.getElementById("rg-email").value,
        password: document.getElementById("rg-pass").value });
      token = d.token; localStorage.setItem("evalbench_token", token); route();
    } catch (e) { document.getElementById("li-err").innerHTML = '<div class="err">' + esc(e.message) + "</div>"; }
  };
}
async function route() {
  const hash = location.hash || "#/dashboard";
  const parts = hash.replace(/^#\//, "").split("/");
  const who = document.getElementById("who");
  if (!token) { who.textContent = ""; return viewLogin(); }
  try {
    if (!me) me = (await api("GET", "/api/v1/auth/me")).user;
    who.textContent = me.fullName + " · ";
    const view = parts[0] || "dashboard";
    if (view === "dashboard") return await viewDashboard();
    if (view === "sets") return await viewSets();
    if (view === "set") return await viewSet(parts[1]);
    if (view === "configs") return await viewConfigs();
    if (view === "runs") return await viewRuns();
    if (view === "run") return await viewRun(parts[1]);
    if (view === "compare") return await viewCompare();
    if (view === "comparisons") return await viewComparisons();
    if (view === "reports") return await viewReports();
    if (view === "help") return await viewHelp();
    return await viewDashboard();
  } catch (e) {
    if (/Sign in|not recognised/i.test(e.message)) { token = ""; me = null; localStorage.removeItem("evalbench_token"); return viewLogin(); }
    app.innerHTML = '<div class="err">' + esc(e.message) + "</div>";
  }
}
document.getElementById("signout").onclick = async (ev) => {
  ev.preventDefault();
  try { await api("POST", "/api/v1/auth/logout"); } catch { /* already out */ }
  token = ""; me = null; localStorage.removeItem("evalbench_token"); location.hash = "#/dashboard"; route();
};
window.addEventListener("hashchange", route);
route();
