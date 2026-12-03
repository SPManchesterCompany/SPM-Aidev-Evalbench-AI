"use strict";
// EvalBench evaluation engine — deterministic classification metrics over
// labelled evaluation sets. Plain JavaScript, no network calls, no API
// keys. Every number the API returns is produced here from (expected,
// predicted) label pairs, and every response carries the counts behind it
// (TP / FP / FN per label and the full confusion matrix) so each metric
// can be recomputed by hand.
//
// Metric definitions (exactly as implemented; see TRD.md):
//   For each label L in the set's label list:
//     TP(L) = cases where expected = L and predicted = L
//     FP(L) = cases where predicted = L and expected != L
//     FN(L) = cases where expected = L and predicted != L
//     precision(L) = TP / (TP + FP), or 0 when TP + FP = 0
//     recall(L)    = TP / (TP + FN), or 0 when TP + FN = 0
//     F1(L)        = 2 * P * R / (P + R), or 0 when P + R = 0
//   accuracy  = correct cases / total cases, or 0 when total = 0
//   macroPrecision / macroRecall / macroF1 = unweighted mean of the
//     per-label values across ALL labels in the set (including labels
//     with no predictions).
//   confusion matrix: rows = expected label, columns = predicted label,
//     in the set's label order; cell = case count.
//   All reported metrics are rounded to 4 decimal places (round4).
//
// Run comparison (compareRuns):
//   deltas = candidate metric − baseline metric (accuracy, macroF1).
//   Per case, comparing correctness against the baseline:
//     fixed    = wrong in baseline, right in candidate
//     broken   = right in baseline, wrong in candidate
//     unchanged = same correctness in both (right in both or wrong in both)
//   Verdict on the macro-F1 delta d:
//     d <= −0.02 → "regression" · d >= +0.02 → "improvement" · else "stable"
//
// Local classifier (predictLabel): a documented keyword scorer used when
// a run is created without explicit predictions. For each label in the
// run's set, the score is the number of that label's keywords (list below)
// that appear as substrings of the lowercased case text. The label with
// the highest score wins; ties go to the earliest label in the set's
// label order; when every score is 0 the LAST label in the set's order
// is returned as the documented fallback.

const REGRESSION_THRESHOLD = 0.02;

const KEYWORDS = {
  billing: ["bill", "invoice", "charge", "payment", "refund", "debit", "price", "vat", "subscription", "trial"],
  technical: ["crash", "error", "loading", "timeout", "freeze", "blank", "bug", "500", "safari", "upload", "update"],
  account: ["email", "account", "profile", "admin", "password", "login", "workspace", "delete my data", "merge", "reactivate"],
  positive: ["love", "brilliant", "recommend", "best", "fast", "great", "excellent"],
  negative: ["worst", "disappointed", "confusing", "losing", "cancelled", "slow", "broken"],
  neutral: ["average", "basics", "deciding", "job", "ordinary", "fine"],
};

function round4(n) { return Math.round((Number(n) + Number.EPSILON) * 10000) / 10000; }

function scoreLabel(text, label) {
  const t = String(text || "").toLowerCase();
  const kws = KEYWORDS[label] || [];
  let score = 0; const hits = [];
  for (const kw of kws) if (t.includes(kw)) { score++; hits.push(kw); }
  return { score, hits };
}

// Predict one label for a text under a set's label list. Returns the label
// plus the per-label score breakdown so the choice is explainable.
function predictLabel(text, labels) {
  const breakdown = labels.map((label) => ({ label, ...scoreLabel(text, label) }));
  let best = null;
  for (const b of breakdown) if (!best || b.score > best.score) best = b;
  if (!best || best.score === 0) {
    const fallback = labels[labels.length - 1];
    return { predictedLabel: fallback, breakdown, fallbackUsed: true };
  }
  return { predictedLabel: best.label, breakdown, fallbackUsed: false };
}

// pairs: [{ expected, predicted }] in case order. labels: ordered label list.
function computeMetrics(pairs, labels) {
  const total = pairs.length;
  let correct = 0;
  const matrix = labels.map(() => labels.map(() => 0));
  const idx = Object.fromEntries(labels.map((l, i) => [l, i]));
  for (const p of pairs) {
    if (p.expected === p.predicted) correct++;
    if (idx[p.expected] !== undefined && idx[p.predicted] !== undefined)
      matrix[idx[p.expected]][idx[p.predicted]]++;
  }
  const perLabel = labels.map((label, i) => {
    let tp = 0, fp = 0, fn = 0;
    for (const p of pairs) {
      if (p.predicted === label && p.expected === label) tp++;
      else if (p.predicted === label) fp++;
      else if (p.expected === label) fn++;
    }
    const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
    const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
    const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
    return { label, tp, fp, fn, support: tp + fn,
      precision: round4(precision), recall: round4(recall), f1: round4(f1), _row: i };
  });
  const mean = (k) => (labels.length === 0 ? 0 : perLabel.reduce((s, r) => s + r[k], 0) / labels.length);
  return {
    total, correct, incorrect: total - correct,
    accuracy: round4(total === 0 ? 0 : correct / total),
    macroPrecision: round4(mean("precision")), macroRecall: round4(mean("recall")),
    macroF1: round4(mean("f1")),
    perLabel: perLabel.map(({ _row, ...rest }) => rest),
    confusion: { labels: [...labels], matrix },
  };
}

// baselinePairs / candidatePairs: [{ caseRef, expected, predicted }] aligned
// by caseRef over the same set. Returns deltas, flip lists and the verdict.
function compareRuns(baselinePairs, candidatePairs, baselineMetrics, candidateMetrics) {
  const candByRef = new Map(candidatePairs.map((p) => [p.caseRef, p]));
  const fixed = [], broken = [], unchanged = [];
  for (const b of baselinePairs) {
    const c = candByRef.get(b.caseRef);
    if (!c) continue;
    const wasRight = b.expected === b.predicted, isRight = c.expected === c.predicted;
    const entry = { caseRef: b.caseRef, expected: b.expected,
      baselinePredicted: b.predicted, candidatePredicted: c.predicted };
    if (!wasRight && isRight) fixed.push(entry);
    else if (wasRight && !isRight) broken.push(entry);
    else unchanged.push(entry);
  }
  const accuracyDelta = round4(candidateMetrics.accuracy - baselineMetrics.accuracy);
  const macroF1Delta = round4(candidateMetrics.macroF1 - baselineMetrics.macroF1);
  const verdict = macroF1Delta <= -REGRESSION_THRESHOLD ? "regression"
    : macroF1Delta >= REGRESSION_THRESHOLD ? "improvement" : "stable";
  return { accuracyDelta, macroF1Delta, verdict, threshold: REGRESSION_THRESHOLD,
    counts: { fixed: fixed.length, broken: broken.length, unchanged: unchanged.length },
    fixed, broken, unchanged };
}

module.exports = { computeMetrics, compareRuns, predictLabel, scoreLabel, round4, KEYWORDS, REGRESSION_THRESHOLD };
