# EvalBench — Project Details

**Product:** EvalBench — Model & Prompt Evaluation Harness
**Service line:** AI Development (Series 10, product 3 of 10)
**Built by:** SPManchester — https://spmanchester.com/
**Showcase team:** SignalWorks AI, Ancoats, Manchester (fictional; seeded local data)

## Summary

EvalBench turns "the new prompt feels better" into numbers. Teams keep
labelled evaluation sets, pin a prompt version or classifier variant to a
set in a run, and get accuracy, per-label precision/recall/F1 (with the
TP/FP/FN counts behind every figure), macro scores and a confusion matrix.
Comparing two runs yields metric deltas, the exact cases the change fixed
or broke, and a ship/no-ship verdict under a ±0.02 macro-F1 regression
rule. The seeded canonical run reproduces entirely by hand: 20 ticket-intent
cases, accuracy 0.85, billing F1 10/13 ≈ 0.7692, macro-F1 0.8498 — and the
v1→v2 comparison shows a change that fixes two cases, breaks two, and is
honestly reported as *stable*.

## At a glance

- 40 files · 10 views · 10 screenshots (1440×900)
- 25 REST endpoints + `GET /health` · 11 SQLite tables
- 51 live tests, all passing, incl. 17 labelled expected-output cases
- Zero external dependencies (Node.js `node:http` / `node:sqlite` / `node:crypto`)
- Palette: deep navy `#0A2540` + cyan `#22D3EE` on `#EEF4F8`

## LinkedIn draft

"The new prompt feels better" is how regressions ship. 🚀

We built EvalBench — an evaluation harness for AI teams — for SPManchester's AI Development portfolio. It keeps labelled evaluation sets, scores every prompt or model run with accuracy, per-label precision/recall/F1 and a confusion matrix, then compares runs case by case: what the change fixed, what it broke, and a clear regression verdict.

Our seeded benchmark reproduces by hand: 20 support-ticket cases, accuracy 0.85, macro-F1 0.8498 — and a prompt revision that fixes two cases and breaks two is reported, honestly, as stable. 51 live tests, zero external dependencies, every number traceable to the case that produced it.

[GitHub link]

#AIDevelopment #LLMOps #Manchester #SPManchester #AIEngineering #PromptEngineering #MLOps #MachineLearning
