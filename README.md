# Backend Lab

Full-stack e-commerce application engineered as a **production-grade QA / SDET test architecture showcase** — session-based auth, transactional outbox + RQ async workers, real-time SSE notifications, automated CI/CD with post-deploy deep probes & auto-rollback, and a **dual-track Agentic E2E testing system**.

```
app/        FastAPI · SQLAlchemy · PostgreSQL · Redis · RQ (outbox + workers)
alembic/    Database migrations + schema-drift tests
frontend/   Vue 3 · TypeScript · Vite · Zod · Vitest · pnpm
e2e/        Playwright (deterministic PR gate) + @e2e-dev/web (runtime agentic E2E) + Bombadil (0-token UI fuzzing)
nginx/      Same-origin gateway (ADR 0001)
perf/       k6 (load / spike) + Locust load tests
.agents/    Authoring-time Agentic QA skills (e2e-feature, planner/generator/healer, review)
.github/    CI (paths-filter + CI Gate + Buildx cache), CD (Staging/AWS + rollback), Nightly Agentic E2E
docs/       ADRs, E2E coverage matrix, QA knowledge base (docs/qa-kb.md)
```

---

## Testing & Automation Architecture

Every layer has an explicit cost, speed, and determinism boundary — **zero-token deterministic checks guard PRs; bounded-budget runtime AI runs off-peak**:

```
PR Gate (fast · 0 token · 100% deterministic · retries: 0)
 ├─ code-check     Ruff lint/format · Pyrefly typecheck · QA guard unit tests (27)
 ├─ testing        pytest 343 tests (unit · integration · Hypothesis PBT · OpenAPI contract · security)
 ├─ vitest         vue-tsc typecheck · Vitest frontend unit tests
 ├─ e2e            Playwright 41 tests (setup/guest/shopper/admin/all · POM · lint-spec · eslint)
 ├─ docker-build   Backend & Frontend Buildx validation (GHA layer cache; tar upload on main only)
 └─ ci-gate        Single Required Check aggregator (enforces strict pass on main, safe skip on PR)

Post-Deploy CD (Staging auto on main · AWS Prod manual approval)
 ├─ Shared composite actions (setup-deploy-ssh · verify-deployed-stack)
 ├─ Immutable SHA image verification (api + frontend)
 ├─ 4 async workers running check + notification_outbox stuck-event check (>5m)
 ├─ Deployment smoke tests (6 tests, lightweight `smoke` dep group) + end-to-end notification probe
 └─ Automatic rollback to previous image tag on any verification failure

Nightly & Weekly Exploration (off-peak · never blocks PR)
 ├─ Bombadil PBT   Daily 0-token autonomous UI fuzzing (--swarm, 45s cap / 15s per run) checking JS/HTTP health + 6 domain UI invariants
 ├─ strict-cache   Mon–Sat replay of cached `--tag replay` journeys (0 LLM calls; skips cleanly if uncached, fails REPLAY_STALE on drift)
 ├─ record         Weekly (Sun) Hybrid run (deterministic shopper setup + `E2E_CACHE_MODE=read-write`) refreshing replay cache + cost table
 └─ explore        Weekly (Sun) scriptless bug bash (`e2e explore --session shopper --max-steps 5`) with screenshots & findings
```

### Dual-Track Agentic E2E Design

| Track | Role | Where It Runs | Guardrails |
|---|---|---|---|
| **Track 1 — Authoring-time Agentic** | AI plans, generates, heals, and independently reviews **deterministic Playwright specs** (`e2e-feature` 6-stage loop: Matrix → Planner → Gate 1 → `draft/` → 3/3 + Healer → `docs/qa-kb.md` → Independent `e2e-review` Gate 2 → promotion) | Local authoring + PR Gate (`0 token` at runtime) | `lint-spec.mjs` + ESLint + `tsc` + `qa-guard.mjs` (blocks destructive cmds, `.env` reads, raw external writes) |
| **Track 2 — Runtime Agentic** | LLM-driven semantic flows (`agent.act`), DOM-resilient structured checks (`agent.extract` + Zod, `agent.assert`), and exploratory QA (`e2e explore`) | Daily `strict-cache` (0 token) + Weekly `record` & `explore` / manual `workflow_dispatch` | `retries: 0`, deterministic `auth.setup.e2e.ts`, `secrets` redaction, `maxSteps: 10–15`, `maxModelCalls: 10–15`, `maxInputTokens: 20_000`, `maxDuration: 5m`, `summarize-usage.mjs` cost table |

### Real Defects Caught by This Suite

- **Month-old outbox poison pill**: Refusing to skip or retry-until-green a flaky notification bell E2E test exposed a stuck outbox event blocking downstream delivery (`AGENTS.md`, `docs/qa-kb.md` #1).
- **Dual-tab concurrent double-charge (F5d)**: Parallel two-tab payment E2E invariant ("exactly one winner, one 200") caught a TOCTOU race in `pay_order` and intent creation, fixed with row-level `with_for_update` locks (issue #6).
- **24 real HTTP 500s**: OpenAPI schema fuzzing (Schemathesis) surfaced unhandled edge cases, subsequently locked down with OpenAPI response-contract tests (`tests/openapi/`).

---

## Quick Start

Prereqs: Docker, `uv`, Node 22 + `pnpm`, `openssl`.

```bash
# One-shot setup: .env with random secrets, self-signed certs,
# dependencies, compose stack, DB migrations, frontend deps
./scripts/setup-dev.sh          # Windows: .\scripts\setup-dev.ps1

cd frontend && pnpm run dev     # App: http://localhost:5173 (API: :8000)
```

Secrets in `.env` are local random values (never commit yours); `.env.example` documents every variable.

---

## Running Tests

```bash
# Backend (unit + integration + Hypothesis PBT + OpenAPI contract; requires postgres + redis)
uv run pytest -m "not deployment"

# Deployment unit regressions (no live server required)
uv run pytest tests/deployment/test_tls_verify.py tests/deployment/test_start_sh.py tests/deployment/test_probe_session.py --confcutdir=tests/deployment

# Frontend unit & typecheck
cd frontend && pnpm exec vue-tsc -b && pnpm test

# Deterministic Playwright E2E + programmatic spec checks (requires full stack)
cd e2e && pnpm i --frozen-lockfile && pnpm run check:spec && pnpm test

# Runtime Agentic E2E (requires full stack + GEMINI_API_KEY in e2e/.env.e2e or env)
cd e2e && pnpm run list:agentic             # list agentic journeys & auth setup
cd e2e && pnpm run test:agentic:record      # record replay cache (read-write)
cd e2e && pnpm run test:agentic:strict      # replay --tag replay cache only (0 LLM calls)
cd e2e && pnpm run test:agentic:live        # live LLM run (--no-cache)
cd e2e && pnpm run explore:agentic          # scriptless exploratory bug bash (--session shopper, 5 steps)
node e2e/scripts/summarize-usage.mjs e2e/.e2e/report.json  # token & cost breakdown table

# Zero-token UI Property-Based Fuzzing (Linux/macOS; requires full stack)
cd e2e && pnpm run test:bombadil:smoke      # 15s single setup check
cd e2e && pnpm run test:bombadil            # 45s --swarm fuzzing campaign (15s/run)

# QA Guard unit tests
node --test scripts/qa-guards.test.ts

# Performance tests (requires running stack)
k6 run perf/load.js
k6 run perf/spike.js
uv run locust -f perf/locustfile.py --headless -u 50 -r 10 -t 30s --host http://localhost:8000
```

## Key Documents

- [docs/e2e-coverage-matrix.md](docs/e2e-coverage-matrix.md) — Feature × test-layer coverage matrix & non-functional roadmap
- [docs/qa-kb.md](docs/qa-kb.md) — Curated QA pitfall knowledge base (checked before every heal/review)
- [AGENTS.md](AGENTS.md) — Anti-flake & zero/empty/error-path testing discipline
- [docs/adr/](docs/adr/) — Architectural Decision Records (0001 same-origin gateway · 0002 sessions over JWT)
