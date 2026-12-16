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

## Agent skills

### Issue tracker

Issues live in GitHub Issues (`Esiokao/backend-lab`) and are operated via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context layout: `GLOSSARY.md` + `docs/adr/` at the repo root (created lazily when terms/decisions are actually resolved). See `docs/agents/domain.md`.

End-to-end tests use e2e; read .agents/skills/e2e/SKILL.md before writing or running one.
