# EvalBench — Product Requirements Document

## 1. Users

- **AI engineers and prompt engineers** iterating on classifiers and prompts
  who need a repeatable score before and after each change.
- **ML / product leads** who approve shipping a model or prompt change and
  need a defensible verdict, not anecdotes.
- **QA-minded team members** maintaining the labelled sets that act as the
  team's ground truth.

Showcase team: SignalWorks AI, a fictional Manchester AI consultancy in
Ancoats, evaluating a ticket-intent classifier and a review-sentiment
classifier for its clients' support products.

## 2. Problem

"The new prompt feels better" is how regressions ship. Without labelled
sets, pinned configurations and run-vs-run comparison, a team cannot say
whether accuracy moved, which label degraded, or which specific cases a
change broke. Spreadsheets and chat screenshots do not survive the next
iteration.

## 3. Functional requirements

| # | Requirement | Acceptance criteria |
|---|---|---|
| FR-1 | Labelled evaluation sets | A set has a name, task, ≥2 labels and cases with expected labels; invalid labels are rejected with 400. |
| FR-2 | Case management | Cases can be added to a set; every case has a stable reference shown in results and flips. |
| FR-3 | Configurations | A configuration records name, kind (prompt version / local classifier) and variant key; runs pin one configuration. |
| FR-4 | Run execution | A run produces one predicted label per case (explicit predictions, seeded variant map, or the documented keyword classifier) and persists predictions plus headline metrics. |
| FR-5 | Metrics | Each run reports accuracy, per-label precision/recall/F1 with TP/FP/FN counts, macro scores and a confusion matrix, all rounded to 4 dp. |
| FR-6 | Run comparison | Comparing two runs on the same set returns metric deltas, fixed/broken/unchanged flips per case and a verdict under the ±0.02 macro-F1 rule; same-run and cross-set comparisons are rejected with 400. |
| FR-7 | Reports | A report can be generated from any comparison, summarising both runs, deltas, flips and verdict. |
| FR-8 | Accounts & scoping | Token auth with owner/staff roles; project profile edits are owner-only (staff get 403); every domain read is scoped to the caller's project (other projects get 404). |
| FR-9 | Console | A 10-view web console where every view is backed by the live API: dashboard, sets, set detail, configurations, runs, run detail, compare, comparisons, reports, settings & help. |

## 4. Engine-behaviour requirements

- Metrics follow the formulas in TRD.md exactly; macro scores are the
  unweighted mean across **all** labels in the set, including labels with
  no predictions.
- The canonical seeded fixture must reproduce by hand: Ticket Intent under
  Prompt v1 → accuracy 0.85, billing F1 10/13 ≈ 0.7692, macro-F1 0.8498,
  confusion matrix [[5,1,1],[1,6,0],[0,0,6]].
- The seeded v1→v2 comparison must report fixed {TKT-03, TKT-09},
  broken {TKT-05, TKT-11}, macro-F1 delta −0.0006 and verdict *stable*.
- Prediction resolution order is fixed and documented (explicit →
  seeded map → keyword classifier with its tie-break and fallback rules).

## 5. KPIs

- Every seeded metric matches its hand-computed value (test suite EB-01…).
- ≥35 automated checks, all passing, including ≥12 labelled
  expected-output cases. Current: **51 checks, 17 labelled, all passing**.
- Zero external dependencies; the whole product runs offline.

## 6. Honesty constraints

All datasets and predictions shipped with the product are seeded local
data for a fictional team. The product must never claim a live hosted-model
connection, real client data or real model results. The local machinery
(metrics, comparison, keyword classifier) is real and implemented.

## 7. Backlog (production engagement)

- Hosted model connectors behind the run interface: OpenAI, Anthropic,
  Google and Azure OpenAI APIs, with per-run cost and latency capture.
- Import of labelled sets from CSV/JSONL and from data platforms; export
  of runs and comparisons.
- Multi-class metrics beyond classification: exact-match / token-overlap
  scoring for free-text outputs, and human-review queues for disputed
  labels.
- Threshold configuration per project (the ±0.02 verdict rule as a
  setting), scheduled regression runs in CI, and Slack/email alerts on a
  *regression* verdict.
- Team workspaces with multiple projects per account and reviewer roles.
