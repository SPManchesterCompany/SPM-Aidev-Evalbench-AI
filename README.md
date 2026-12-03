<div align="center">

# EvalBench — Enterprise AI Model & Prompt Evaluation Harness

### *Measure the change before you ship it.*

**Built with ❤️ by [SPManchester Private Limited](https://www.spmanchester.com)**

[![CI](https://img.shields.io/github/actions/workflow/status/serviceprovidermanchester/spm-aidev-evalbench/ci.yml?branch=main&style=for-the-badge&label=CI%20Tests)](https://github.com/serviceprovidermanchester/spm-aidev-evalbench/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-0A2540.svg?style=for-the-badge)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-22D3EE.svg?style=for-the-badge)](CONTRIBUTING.md)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.5.0-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![SQLite](https://img.shields.io/badge/SQLite-Built--in%20node%3Asqlite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://nodejs.org/api/sqlite.html)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0%20Runtime-success?style=for-the-badge)](package.json)

[![GitHub Stars](https://img.shields.io/github/stars/serviceprovidermanchester/spm-aidev-evalbench?style=social)](https://github.com/serviceprovidermanchester/spm-aidev-evalbench/stargazers)
[![GitHub Forks](https://img.shields.io/github/forks/serviceprovidermanchester/spm-aidev-evalbench?style=social)](https://github.com/serviceprovidermanchester/spm-aidev-evalbench/network/members)

[Quick Start](#-quick-start) • [Architecture](#-architecture) • [API Reference](#-api-reference) • [Screenshots](#-web-console-screenshots) • [Roadmap](#-roadmap) • [About SPManchester](#-about-spmanchester-private-limited)

</div>

---

## Overview

**EvalBench** is an enterprise-grade, zero-dependency AI model and prompt evaluation harness engineered by **[SPManchester Private Limited](https://www.spmanchester.com)** as part of our **AI Engineering & LLMOps Software Solutions** suite.

When an AI team says *"the new prompt feels better,"* EvalBench replaces guesswork with auditable engineering evidence. It stores labelled evaluation sets, pins prompt versions or local classifier configurations to reproducible runs, computes accuracy, per-label Precision / Recall / F1, and full confusion matrices, and executes case-by-case **run-vs-run regression comparisons** with a documented ship/no-ship threshold verdict.

![EvalBench Run Detail — Per-label metrics and confusion matrix](screenshots/06-run-detail.png)

---

## The Problem It Solves

Prompt iterations and model updates are too often reviewed by eyeballing a handful of outputs. Without structured evaluation harnesses:

- **Silent Regressions:** Teams cannot tell whether overall accuracy improved while a critical label quietly degraded.
- **Zero Traceability:** Spreadsheets and chat screenshots fail to track *which exact test cases* flipped from passing to failing.
- **Unreliable Ship Decisions:** Product and ML leads lack an objective, threshold-driven regression verdict (`improvement`, `stable`, or `regression`).

**EvalBench** answers three critical release questions with deterministic numbers:
1. **How good is it?** — Accuracy, per-label Precision / Recall / F1 (with raw `TP`/`FP`/`FN` counts), macro scores, and confusion matrices.
2. **What changed?** — Exact run-vs-run metric deltas and per-case flip lists (`fixed`, `broken`, `unchanged`).
3. **Should it ship?** — Automated regression verdict under the `±0.02` macro-F1 threshold rule.

---

## Architecture

EvalBench is built as a self-contained, single-process Node.js application using only built-in modules (`node:http`, `node:sqlite`, `node:crypto`), serving both a 25-endpoint REST API and a 10-view Single Page Application (SPA) console.

```mermaid
flowchart LR
    UI["Web Console (SPA)<br/>10 Views • Hash Routing"] -->|REST / JSON<br/>Bearer Token| Router["HTTP Router<br/>backend/src/app.js"]
    Router --> Auth["Auth & Scoping Middleware<br/>Owner / Staff Roles • project_id"]
    Auth --> Routes["API Route Modules<br/>auth · evals · misc"]
    Routes --> Seed["Shared Execution Layer<br/>executeRun · createComparison"]
    Seed --> Engine["Deterministic Scoring Engine<br/>backend/src/ai/engine.js"]
    Seed --> DB[("SQLite (node:sqlite)<br/>11 Project-Scoped Tables")]
```

### How the Scoring Engine Works

The core engine ([`backend/src/ai/engine.js`](backend/src/ai/engine.js)) is pure, deterministic, and requires **zero external API keys**:

- **Metrics (`computeMetrics`):** Computes `TP`, `FP`, `FN`, `precision`, `recall`, and `F1` per label, overall `accuracy`, unweighted macro averages across all labels in the set, and an `N × N` confusion matrix (`rows = expected`, `columns = predicted`). All figures round to 4 decimal places (`round4`).
- **Run Comparison (`compareRuns`):** Aligns baseline and candidate runs by case reference, computes `candidate − baseline` deltas, classifies every case as `fixed`, `broken`, or `unchanged`, and assigns the verdict:
  - `macroF1Delta <= -0.02` → **`regression`**
  - `macroF1Delta >= +0.02` → **`improvement`**
  - Otherwise → **`stable`**
- **Prediction Resolution (`executeRun`):** Resolves one predicted label per case in order:
  1. Explicit predictions supplied by the caller (`POST /api/v1/runs`).
  2. Seeded prediction map for the configuration's variant (`backend/src/seed-data.js`).
  3. Documented local keyword classifier (`predictLabel`) with deterministic tie-breaking and zero-score fallback.

> [!NOTE]
> **Seeded Data Transparency:** All evaluation sets, cases, and variant predictions shipped in the default workspace represent seeded local data for a fictional Manchester AI consultancy (*SignalWorks AI, Ancoats*) so every metric reconciles by hand. In production deployments, hosted model providers (OpenAI, Anthropic, Google Gemini, Azure OpenAI) plug in behind the same `executeRun` interface.

---

## Key Features

- **Labelled Evaluation Sets:** Manage multiple datasets per project workspace with strict label validation and stable case references (`TKT-01`, `REV-01`, etc.).
- **Versioned Configurations:** Pin prompt versions and local classifier variants to runs for reproducible benchmarking.
- **Full Metric Traceability:** Every API response includes raw `TP`, `FP`, and `FN` counts alongside Precision, Recall, F1, Macro-F1, and Confusion Matrices.
- **Case-Level Regression Diffs:** Compare any two runs on the same set to inspect exact metric deltas and `fixed` / `broken` / `unchanged` case flips.
- **Regression Reports & Notifications:** Generate shareable audit reports from comparisons and track workspace notifications.
- **Multi-Tenant Project Scoping & RBAC:** Token-based authentication (`scrypt` password hashing) with `owner` and `staff` roles; cross-project reads strictly return `404`.
- **10-View Web Console:** Clean, responsive SPA (`#0A2540` deep navy + `#22D3EE` cyan) where every view is backed by live API calls.
- **Zero External Runtime Dependencies:** Runs on Node.js `>=22.5.0` built-ins with zero `npm install` supply-chain overhead.

---

## Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Runtime** | Node.js `>= 22.5.0` | Core server runtime using `node:http` and `node:crypto` |
| **Database** | SQLite (`node:sqlite`) | Embedded WAL-mode persistence across 11 project-scoped tables |
| **Frontend** | Vanilla JS / HTML5 / CSS3 | Hash-routed 10-view SPA served directly by the backend |
| **Testing** | Custom HTTP Test Harness | 51 live end-to-end checks against isolated temporary databases |
| **Containerization** | Docker (`node:22-alpine`) | Production-ready container image with built-in healthcheck |
| **CI/CD** | GitHub Actions | Automated syntax verification and full 51-check test suite on push/PR |

---

## Quick Start

### Prerequisites

- **Node.js `>= 22.5.0`** (required for built-in `node:sqlite`)
- **Git**

### 1. Clone the Repository

```bash
git clone https://github.com/serviceprovidermanchester/spm-aidev-evalbench.git
cd spm-aidev-evalbench
```

### 2. Configure Environment Variables (Optional)

Copy `.env.example` to `.env` if you want to customize the port, host, or SQLite database path:

```bash
cp .env.example .env
```

| Variable | Default | Description |
|---|---|---|
| `PORT` | `4000` | HTTP server port |
| `HOST` | `0.0.0.0` | Network interface to bind |
| `DB_PATH` | `./backend/data/evalbench.sqlite` | SQLite database file path |

### 3. Start the Server

```bash
npm start
# or directly: node backend/src/server.js
```

Open **`http://localhost:4000/`** in your browser, or verify health:

```bash
curl http://localhost:4000/health
```

### Seeded Showcase Credentials

The database seeds idempotently on first start with a complete demo workspace:

| Role | Email | Password |
|---|---|---|
| **Owner** | `owner@signalworksai.co.uk` | `Owner2026!` |
| **Staff** | `team@signalworksai.co.uk` | `Team2026!` |

> Registering a new account via the UI or `POST /api/v1/auth/register` provisions a clean, isolated workspace.

### Docker Quick Start

```bash
docker build -t spm-aidev-evalbench .
docker run --rm -p 4000:4000 spm-aidev-evalbench
```

---

## Usage Examples

### Authenticate & Execute an Evaluation Run

```bash
# 1. Sign in and capture bearer token
TOKEN=$(curl -s -X POST http://localhost:4000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"owner@signalworksai.co.uk","password":"Owner2026!"}' \
  | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.token)")

# 2. List evaluation sets
curl -s http://localhost:4000/api/v1/eval-sets \
  -H "Authorization: Bearer $TOKEN"

# 3. Compare two runs (baseline vs candidate)
curl -s -X POST http://localhost:4000/api/v1/comparisons \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"baselineRunId": 1, "candidateRunId": 2}'
```

### Canonical Benchmark Verification

In the seeded **Ticket Intent** dataset (20 cases across `billing`, `technical`, `account`):
- **Prompt v1:** Accuracy `17/20 = 0.85`, Billing F1 `10/13 ≈ 0.7692`, Macro-F1 `0.8498`.
- **Prompt v2:** Fixes `TKT-03` & `TKT-09`, breaks `TKT-05` & `TKT-11` → Macro-F1 `0.8492` (delta `-0.0006` → **`stable`**).

---

## Testing & Verification

Run the syntax check and live end-to-end test suite:

```bash
npm run check
npm test
```

The test harness ([`tests/run-tests.js`](tests/run-tests.js)) boots the real HTTP server against a fresh temporary SQLite database and executes **51 automated checks**, including **17 hand-computed expected-output cases (`EB-01`…`EB-17`)**. See [docs/VERIFICATION.md](docs/VERIFICATION.md) for the full verification report.

---

## API Reference

EvalBench exposes **25 REST endpoints** under `/api/v1` plus `GET /health`:

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/health` | Service health & database row counts |
| `POST` | `/api/v1/auth/register` | Create owner account & isolated workspace |
| `POST` | `/api/v1/auth/login` | Authenticate & receive bearer token |
| `POST` | `/api/v1/auth/logout` | Invalidate active session token |
| `GET` / `PUT` | `/api/v1/auth/me` | View or update authenticated user profile |
| `GET` | `/api/v1/dashboard` | Workspace KPIs, recent runs & comparisons |
| `GET` / `PUT` | `/api/v1/project` | Project profile (`PUT` restricted to `owner`) |
| `GET` / `POST` | `/api/v1/eval-sets` | List or create labelled evaluation sets |
| `GET` | `/api/v1/eval-sets/:id` | Evaluation set detail with ordered cases |
| `POST` | `/api/v1/eval-sets/:id/cases` | Append a labelled test case to a set |
| `GET` / `POST` | `/api/v1/configs` | List or create prompt/classifier configurations |
| `GET` | `/api/v1/configs/:id` | Configuration detail |
| `GET` / `POST` | `/api/v1/runs` | List or execute evaluation runs |
| `GET` | `/api/v1/runs/:id` | Run detail: metrics, confusion matrix, per-case results |
| `GET` / `POST` | `/api/v1/comparisons` | List or create run-vs-run comparisons |
| `GET` | `/api/v1/comparisons/:id` | Comparison detail with `fixed`/`broken`/`unchanged` flips |
| `GET` / `POST` | `/api/v1/reports` | List or generate regression reports |
| `GET` | `/api/v1/notifications` | Fetch workspace notifications |
| `PATCH` | `/api/v1/notifications/read` | Mark notifications as read |

---

## Repository Structure

```text
spm-aidev-evalbench/
├── .github/                  # GitHub Actions CI & Issue/PR templates
├── backend/
│   ├── src/
│   │   ├── ai/engine.js      # Pure deterministic metrics, confusion matrix & comparison engine
│   │   ├── middleware/       # Auth, error mapping & request validation
│   │   ├── routes/           # REST API route handlers (auth, evals, misc)
│   │   ├── utils/            # JSON response helpers, scrypt & token utilities
│   │   ├── app.js            # HTTP router & static asset server
│   │   ├── db.js             # SQLite WAL connection & schema migrations
│   │   ├── seed-data.js      # Seeded evaluation sets, cases & variant predictions
│   │   ├── seed.js           # Idempotent seeding & shared run/comparison execution
│   │   └── server.js         # HTTP server entrypoint
│   ├── package.json
│   └── README.md
├── database/                 # SQL schema reference & seed summary
├── docs/                     # PRD, TRD, Verification Report & Project Details
├── preview/                  # Automated screenshot rendering pipeline
├── screenshots/              # 10 full-resolution (1440×900) console screenshots
├── tests/                    # Live HTTP end-to-end test suite (51 checks)
├── web/                      # 10-view Single Page Application (SPA)
├── .env.example              # Environment configuration template
├── .gitignore
├── CODE_OF_CONDUCT.md
├── CONTRIBUTING.md
├── Dockerfile
├── LICENSE                   # MIT License (SPManchester Private Limited)
├── Makefile
├── package.json
├── README.md
└── SECURITY.md
```

---

## Web Console Screenshots

| Dashboard | Evaluation Sets |
|---|---|
| ![Dashboard](screenshots/01-dashboard.png) | ![Eval sets](screenshots/02-eval-sets.png) |
| **Set Detail** | **Configurations** |
| ![Set detail](screenshots/03-set-detail.png) | ![Configurations](screenshots/04-configs.png) |
| **Runs** | **Run Detail** |
| ![Runs](screenshots/05-runs.png) | ![Run detail](screenshots/06-run-detail.png) |
| **Compare Runs** | **Comparisons** |
| ![Compare](screenshots/07-compare.png) | ![Comparisons](screenshots/08-comparisons.png) |
| **Reports** | **Settings & Help** |
| ![Reports](screenshots/09-reports.png) | ![Settings & help](screenshots/10-settings-help.png) |

---

## Roadmap

- [ ] **Hosted LLM Connectors:** Native adapters for OpenAI, Anthropic, Google Gemini, and Azure OpenAI behind the `executeRun` interface with token cost and latency tracking.
- [ ] **Dataset Import/Export:** Bulk CSV/JSONL ingestion for evaluation sets and downloadable JSON/Markdown comparison reports.
- [ ] **Configurable Regression Thresholds:** Per-project custom macro-F1 and per-label minimum F1 gates.
- [ ] **CI/CD & Webhook Alerts:** Automated GitHub Action evaluation gates with Slack/email alerts on `regression` verdicts.
- [ ] **Free-Text Scoring:** Exact-match and token-overlap F1 metrics for generative tasks alongside classification.

---

## Contributing & Governance

Contributions are always welcome! Please review our [Contributing Guide](CONTRIBUTING.md), [Code of Conduct](CODE_OF_CONDUCT.md), and [Security Policy](SECURITY.md) before submitting a pull request.

Additional technical documentation is available in [`docs/`](docs/):
- [Product Requirements Document (PRD)](docs/PRD.md)
- [Technical Requirements Document (TRD)](docs/TRD.md)
- [Verification Report](docs/VERIFICATION.md)
- [Project Summary & Overview](docs/PROJECT-DETAILS.md)

---

## License & Author

- **Author:** Sayed Mudassar Akbar
- **Maintainer:** SPManchester Private Limited
- **License:** Distributed under the [MIT License](LICENSE). `Copyright (c) 2026 SPManchester Private Limited`.

---

## About SPManchester Private Limited

**[SPManchester Private Limited](https://www.spmanchester.com)** is a Manchester-based software engineering and AI consultancy building production-ready web platforms, mobile applications, enterprise SaaS systems, and developer-focused AI/LLMOps tooling.

- **Website:** [https://www.spmanchester.com](https://www.spmanchester.com)
- **Contact & Support:** [info@spmanchester.com](mailto:info@spmanchester.com)
- **GitHub:** [@serviceprovidermanchester](https://github.com/serviceprovidermanchester)

*If you find EvalBench useful for your AI engineering workflow, please consider giving this repository a ⭐!*
