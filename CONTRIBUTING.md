# Contributing to EvalBench

Thank you for your interest in contributing to **EvalBench**, an open-source AI model and prompt evaluation harness built and maintained by **[SPManchester Private Limited](https://www.spmanchester.com)** (Author: **Sayed Mudassar Akbar**).

We welcome bug reports, feature proposals, documentation improvements, and pull requests from the community.

---

## Code of Conduct

All contributors and maintainers are expected to abide by our [Code of Conduct](CODE_OF_CONDUCT.md). Please read it before participating.

---

## Development Setup

### Prerequisites

- **Node.js `>= 22.5.0`** (required for built-in `node:sqlite`)
- **Git**

### Local Workflow

1. **Fork & Clone**
   ```bash
   git clone https://github.com/serviceprovidermanchester/spm-aidev-evalbench.git
   cd spm-aidev-evalbench
   ```

2. **Create a Feature Branch**
   ```bash
   git checkout -b feat/your-feature-name
   ```

3. **Run Syntax Checks & Live Test Suite**
   ```bash
   npm run check
   npm test
   ```
   All **51 live end-to-end checks** must pass against a fresh temporary SQLite database before opening a pull request.

4. **Start the Development Server**
   ```bash
   npm start
   ```
   The web console is available at `http://localhost:4000/` and the health endpoint at `GET /health`.

---

## Commit Conventions

We follow the **[Conventional Commits](https://www.conventionalcommits.org/)** specification:

- `feat:` — A new feature or capability
- `fix:` — A bug fix
- `docs:` — Documentation-only changes
- `refactor:` — Code restructuring without changing external behaviour
- `test:` — Adding or updating tests
- `chore:` — Maintenance, CI, or build configuration updates

Example:
```text
feat(engine): add macro-F1 threshold configuration per project
```

---

## Engineering Standards

- **Zero Runtime Dependencies:** EvalBench intentionally uses only Node.js built-in modules (`node:http`, `node:sqlite`, `node:crypto`). Do not introduce third-party npm runtime dependencies without prior maintainer approval.
- **Deterministic & Verifiable Metrics:** Any change to `backend/src/ai/engine.js` must include hand-verifiable test cases in `tests/run-tests.js` and updated formulas in `docs/TRD.md`.
- **Project Scoping:** All domain queries must remain strictly scoped by `project_id` (cross-project reads must return `404`).

---

## Reporting Issues

Before opening a new issue, please search existing issues to avoid duplicates. When filing a bug report, include:

- Node.js version (`node -v`) and operating system
- Steps to reproduce the behaviour
- Expected vs. actual HTTP status / output

For security vulnerabilities, **do not** open a public issue. Follow our [Security Policy](SECURITY.md) instead.

---

## Contact & Maintainers

- **Maintainer:** SPManchester Private Limited (Author: Sayed Mudassar Akbar)
- **Website:** [https://www.spmanchester.com](https://www.spmanchester.com)
- **Email:** [info@spmanchester.com](mailto:info@spmanchester.com)
