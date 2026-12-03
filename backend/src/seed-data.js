"use strict";
// Seed data for EvalBench. The showcase team is SignalWorks AI, a fictional
// Manchester AI consultancy evaluating the classifiers behind its clients'
// support products. All evaluation sets, cases and run predictions below are
// seeded local data: predictions for the seeded runs are fixed per case in
// SEEDED_PREDICTIONS so every metric is deterministic and hand-computable.
//
// Canonical fixture — the Ticket Intent set (20 cases, labels billing /
// technical / account) under Prompt v1 (intent-v1) is built so that:
//   accuracy = 17/20 = 0.85
//   billing:   TP=5 FP=1 FN=2 → P=5/6≈0.8333, R=5/7≈0.7143, F1=10/13≈0.7692
//   technical: TP=6 FP=1 FN=1 → P=6/7≈0.8571, R=6/7≈0.8571, F1=6/7≈0.8571
//   account:   TP=6 FP=1 FN=0 → P=6/7≈0.8571, R=1,      F1=12/13≈0.9231
//   macro-F1 = (10/13 + 6/7 + 12/13) / 3 = 232/273 ≈ 0.8498
// Prompt v2 (intent-v2) fixes cases TKT-03 and TKT-09 and breaks TKT-05 and
// TKT-11: also 17/20 correct, macro-F1 107/126 ≈ 0.8492 (delta −0.0006 →
// verdict "stable" under the ±0.02 rule).
const PRODUCT = {
  name: "EvalBench", tagline: "Measure the change before you ship it",
  serviceId: "spm-aidev-evalbench-api",
  ownerName: "Maya Patel", ownerEmail: "owner@signalworksai.co.uk", ownerPassword: "Owner2026!",
  staffName: "Liam Carter", staffEmail: "team@signalworksai.co.uk", staffPassword: "Team2026!",
};
const PROJECT = {
  name: "SignalWorks AI — Evaluation Workspace", slug: "signalworks-ai",
  team: "SignalWorks AI", sector: "AI consultancy", location: "Ancoats, Manchester",
};

const TICKET_CASES = [
  ["TKT-01", "Invoice charged twice this month", "billing"],
  ["TKT-02", "Refund for cancelled subscription not received", "billing"],
  ["TKT-03", "Card charged after free trial ended", "billing"],
  ["TKT-04", "VAT invoice missing for April payment", "billing"],
  ["TKT-05", "Direct debit taken on wrong date", "billing"],
  ["TKT-06", "Price increase notice unclear on bill", "billing"],
  ["TKT-07", "Payment failed but money left account", "billing"],
  ["TKT-08", "App crashes on login after update", "technical"],
  ["TKT-09", "Password reset link returns 500 error", "technical"],
  ["TKT-10", "Export to CSV produces blank file", "technical"],
  ["TKT-11", "Two-factor codes arrive ten minutes late", "technical"],
  ["TKT-12", "Dashboard charts not loading in Safari", "technical"],
  ["TKT-13", "API returns timeout on large reports", "technical"],
  ["TKT-14", "Mobile app freezes when uploading photo", "technical"],
  ["TKT-15", "Change email address on my account", "account"],
  ["TKT-16", "Close account and delete my data", "account"],
  ["TKT-17", "Add a second admin to workspace", "account"],
  ["TKT-18", "Update company name on profile", "account"],
  ["TKT-19", "Merge two accounts into one", "account"],
  ["TKT-20", "Reactivate account after suspension", "account"],
];
const INTENT_V1 = {
  "TKT-01": "billing", "TKT-02": "billing", "TKT-03": "technical", "TKT-04": "billing",
  "TKT-05": "billing", "TKT-06": "billing", "TKT-07": "account", "TKT-08": "technical",
  "TKT-09": "billing", "TKT-10": "technical", "TKT-11": "technical", "TKT-12": "technical",
  "TKT-13": "technical", "TKT-14": "technical", "TKT-15": "account", "TKT-16": "account",
  "TKT-17": "account", "TKT-18": "account", "TKT-19": "account", "TKT-20": "account",
};
const INTENT_V2 = {
  "TKT-01": "billing", "TKT-02": "billing", "TKT-03": "billing", "TKT-04": "billing",
  "TKT-05": "technical", "TKT-06": "billing", "TKT-07": "account", "TKT-08": "technical",
  "TKT-09": "technical", "TKT-10": "technical", "TKT-11": "account", "TKT-12": "technical",
  "TKT-13": "technical", "TKT-14": "technical", "TKT-15": "account", "TKT-16": "account",
  "TKT-17": "account", "TKT-18": "account", "TKT-19": "account", "TKT-20": "account",
};
const REVIEW_CASES = [
  ["REV-01", "Absolutely love the new dashboard, so fast", "positive"],
  ["REV-02", "Best onboarding experience we have had", "positive"],
  ["REV-03", "Support replied in minutes, brilliant", "positive"],
  ["REV-04", "Would recommend to every ops team", "positive"],
  ["REV-05", "App keeps losing my saved work", "negative"],
  ["REV-06", "Billing page is confusing and slow", "negative"],
  ["REV-07", "Worst update this year, nothing works", "negative"],
  ["REV-08", "Cancelled after two weeks, very disappointed", "negative"],
  ["REV-09", "It does the job, nothing special", "neutral"],
  ["REV-10", "Average features for the price", "neutral"],
  ["REV-11", "Used it twice, still deciding", "neutral"],
  ["REV-12", "Documentation covers the basics", "neutral"],
];
// Sentiment v1: 10/12 correct (accuracy 0.8333). positive TP=3 FP=1 FN=1
// (F1 0.75); negative TP=3 FP=0 FN=1 (P=1, R=0.75, F1=6/7≈0.8571); neutral
// TP=4 FP=1 FN=0 (P=0.8, R=1, F1=8/9≈0.8889); macro-F1 ≈ 0.832.
const SENTIMENT_V1 = {
  "REV-01": "positive", "REV-02": "positive", "REV-03": "neutral", "REV-04": "positive",
  "REV-05": "negative", "REV-06": "positive", "REV-07": "negative", "REV-08": "negative",
  "REV-09": "neutral", "REV-10": "neutral", "REV-11": "neutral", "REV-12": "neutral",
};
const SEEDED_PREDICTIONS = {};
for (const [ref, label] of Object.entries(INTENT_V1)) SEEDED_PREDICTIONS["intent-v1:" + ref] = label;
for (const [ref, label] of Object.entries(INTENT_V2)) SEEDED_PREDICTIONS["intent-v2:" + ref] = label;
for (const [ref, label] of Object.entries(SENTIMENT_V1)) SEEDED_PREDICTIONS["sentiment-v1:" + ref] = label;

const SETS = [
  { ref: "ticket-intent", name: "Ticket Intent — Support Tickets", task: "Ticket intent classification for a Manchester SaaS helpdesk",
    labels: ["billing", "technical", "account"], cases: TICKET_CASES },
  { ref: "review-sentiment", name: "Review Sentiment — Product Reviews", task: "Review sentiment classification for a product feedback feed",
    labels: ["positive", "negative", "neutral"], cases: REVIEW_CASES },
];
const CONFIGS = [
  { name: "Prompt v1 — ticket intent", kind: "prompt-version", variant: "intent-v1",
    description: "First production prompt for the ticket-intent classifier: one-line instruction, labels listed alphabetically." },
  { name: "Prompt v2 — ticket intent", kind: "prompt-version", variant: "intent-v2",
    description: "Revised prompt adding two worked examples per label and an explicit money-movement rule for billing." },
  { name: "Sentiment baseline v1", kind: "prompt-version", variant: "sentiment-v1",
    description: "Baseline sentiment prompt used across the review feed before any tuning." },
  { name: "Keyword classifier — local", kind: "local-classifier", variant: "keyword-v1",
    description: "The documented keyword scorer in the engine: per-label keyword hits, earliest label wins ties, last label is the zero-score fallback." },
];
module.exports = { PRODUCT, PROJECT, SETS, CONFIGS, SEEDED_PREDICTIONS };
