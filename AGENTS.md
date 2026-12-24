# AGENTS.md

Guidance for AI agents working in this repo.

## Testing discipline

1. **Flaky tests are signals, not noise.** Never skip, disable, or "retry
   until green" a flaky test without a written root-cause investigation
   (logs, DB state, timeline). Treat every flake as an undiagnosed bug
   until proven otherwise. (2026-12-15: a month-old outbox poison pill hid
   behind one flaky bell test — the test was right all along.)
2. **Zero/empty/none cases are mandatory.** For any fan-out, list, queue,
   or aggregation feature, the "no items" case is a required test
   (e.g., restock with zero followers). Error paths get the same coverage
   as happy paths.

## CI/CD & verification conventions

1. **Single required check (`CI Gate`)**: `main` branch protection requires only `CI Gate`. Keep `paths-filter` `unknown` exclusions updated when adding non-runtime top-level directories (`.agents/`, `.pi/`, `perf/`, docs) so doc/skill edits do not trigger full test suites.
2. **Explicit readiness waits in CI**: Any CI job starting PostgreSQL/Redis via Docker Compose must wait with `scripts/wait_for.sh` before running `setup_test_db.py` or migrations.
3. **Lightweight CD smoke deps**: Deployment smoke workflows install only the `smoke` dependency group (`uv sync --locked --no-install-project --only-group smoke`). Running `tests/deployment/` unit tests locally without `DATABASE_URL` requires `--confcutdir=tests/deployment`.
4. **Provider-named API secrets**: Name external LLM secrets after the issuing provider (e.g., `GEMINI_API_KEY`, matching `e2e/.env.e2e` and `e2e/e2e.config.ts`) rather than generic names like `E2E_API_KEY`, so rotation and billing ownership stay unambiguous.
5. **Fresh worktree pre-commit**: Never bypass pre-commit with `--no-verify`; in a fresh worktree where `e2e/` hooks fail with missing binaries, run `pnpm --dir e2e install --frozen-lockfile` first.

## Agent skills

### Issue tracker

Issues live in GitHub Issues (`Esiokao/backend-lab`) and are operated via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context layout: `GLOSSARY.md` + `docs/adr/` at the repo root (created lazily when terms/decisions are actually resolved). See `docs/agents/domain.md`.

End-to-end tests use e2e; read .agents/skills/e2e/SKILL.md before writing or running one.
