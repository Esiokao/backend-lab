---
name: pstack-workflow
description: Use when a feature, bug fix, investigation, migration, or security-sensitive change needs an evidence-driven path from request to verified completion, especially when time pressure encourages skipping discovery, tests, independent verification, or review.
---

# Evidence-driven engineering workflow

Use this skill as the orchestration layer. Existing skills remain authoritative for their own subjects:

- `ask-matt` routes this repository's idea-to-ship flow.
- `test-driven-development` requires a failing test before production code.
- `systematic-debugging` governs bugs, failures, and unexpected behavior.
- `security-and-hardening` governs threat modeling, abuse cases, security gates, and security verification.
- `code-review` governs this repository's fixed-point, Standards, and Spec review.
- `verification-before-completion` governs fresh evidence before completion claims.
- `openspec-propose`, `i-have-adhd`, and `design-taste-frontend` apply when their triggers match.

Do not replace these skills with a second set of weaker instructions.

## The contract

Before implementation, write two short statements:

```text
Done means: <observable acceptance conditions and verification evidence>.
Keep: <existing behavior, contracts, decisions, or constraints that must remain true>.
```

`Done means` must be checkable by a command, test, inspection, or explicit user decision. `Keep` must name compatibility boundaries. If either statement cannot be written because the request is ambiguous, stop implementation and clarify or use the repository's specification flow.

Treat the task as incomplete until the contract, evidence ledger, independent verification, and final review are all accounted for.

## Main path

### 1. Establish the source of truth

Read the smallest relevant set before changing code:

1. `AGENTS.md` and applicable nested instructions.
2. `GLOSSARY.md` and relevant `docs/adr/` entries; follow `docs/agents/domain.md`.
3. The originating issue or spec. This repository uses GitHub Issues; follow `docs/agents/issue-tracker.md`.
4. The current implementation, tests, callers, configuration, and recent diff.

Do not invent a new endpoint, abstraction, domain term, or architecture decision before checking whether the requested behavior already exists. If the request may describe an existing capability, prove that first and report a no-op or targeted gap rather than duplicating it.

For multi-session work, keep grilling, specification, and ticket creation in the same context as `ask-matt` requires. After a ticket is self-contained, its implementation context may be cleared. Do not clear context at every phase for ceremony.

### 2. Select the narrowest path

Choose the existing process that matches the observable problem:

- New or unclear feature: use the repository's specification/planning flow, then TDD.
- Bug, failing test, regression, or flaky behavior: use `systematic-debugging`; establish a tight failing feedback loop before proposing a fix.
- Security-sensitive or externally integrated behavior: use `security-and-hardening` before implementation. Its Ask First rules still apply when the user calls a feature internal.
- UI change: use `design-taste-frontend` for design and implementation quality.
- Existing plan with independent tasks: use the relevant execution/subagent workflow and preserve task review gates.
- Branch or PR review: use the repository `code-review` skill with a supplied fixed point.

Do not run every skill by default. Load the process skill that governs the problem, then the implementation skill that governs the code.

### 3. Investigate before editing

For a bug or unexpected result:

1. Reproduce the current failure with one focused command.
2. Record the exact command, environment, output, frequency, and relevant boundary state.
3. Trace the behavior to a violated invariant or root cause.
4. Test one explicit hypothesis at a time.
5. Write the regression test before the production fix.

For a feature:

1. Trace the existing route, module, schema, callers, persistence, and tests.
2. Identify the smallest missing behavior and its compatibility boundary.
3. Write the acceptance test before production code.

A green test that never failed against the old behavior is not evidence that the test protects the change.

### 4. Implement in small slices

Use the applicable TDD cycle:

```text
RED: write one behavior-level test and run it; confirm the expected failure.
GREEN: make the smallest causal change and run the focused test.
REFACTOR: improve structure only while the focused test remains green.
```

Preserve unrelated behavior. Avoid speculative abstractions, bundled refactors, and changes justified only by future possibilities.

For security-sensitive work, threat-model trust boundaries and assets, run STRIDE as appropriate, write abuse-case-first tests, and resolve `Ask First` decisions before implementation. Validate external input at boundaries, authenticate and authorize protected behavior, and verify the security checklist after implementation.

### 5. Keep a verification ledger

For every acceptance condition, record:

| Claim | Fresh command or inspection | Expected evidence | Result |
|---|---|---|---|
| `<condition>` | `<exact command/path>` | `<what proves it>` | `pass/fail/not run` |

Run the command after the final relevant edit. Read the complete output and exit code. An agent report, an old test run, or “it should work” is not verification evidence.

Classify failures before acting:

- Retry only a demonstrably transient infrastructure failure.
- Treat product failures and `not found` results as evidence to investigate.
- Escalate permission failures instead of retrying the same action.

### 6. Independent verification

Before calling the work complete, use a fresh context that did not implement the change. Give the verifier:

- the `Done means` and `Keep` contract;
- the changed-file list and final diff;
- the root-cause or design claim;
- the verification ledger and test outputs.

Ask it to check missing acceptance criteria, regressions, scope creep, weak or vacuous tests, and unverified claims. For security work, include abuse cases and threat-model assumptions. Fix actionable findings and rerun covering checks.

The implementer cannot be the sole verifier. A passing test suite is not a substitute for independent review.

### 7. Final review and closeout

Use the repository's `code-review` skill for an implementation diff:

1. Pin and resolve a fixed point.
2. Confirm `git diff <fixed-point>...HEAD` is non-empty.
3. Locate the originating issue/spec or explicitly record that none exists.
4. Run Standards and Spec review as separate axes.
5. Fix actionable findings and re-verify.

Then inspect status and the final diff. Close the issue or shape the PR only when fresh evidence supports every acceptance condition. Run `retro` when the work exposes a process, navigation, test, or tooling improvement; record environment improvements rather than speculative product changes.

## Pressure rules

| Pressure claim | Required response |
|---|---|
| “Just patch it” | Reproduce and identify the root cause first; add a failing regression test. |
| “Tests already pass” | Determine whether the tests cover the requested behavior and run fresh, focused evidence. |
| “It is internal” | Apply the security model to trust boundaries, input, authorization, outbound calls, and data exposure. |
| “Add a new endpoint” | Search existing routes, contracts, callers, and tests before creating a duplicate. |
| “No time for review” | Narrow the scope; keep independent verification and final review. |
| “The agent said it is done” | Inspect the diff and rerun the command that proves the claim. |
| “Use a standard fixed point later” | Pin the fixed point before the review; bad refs and empty diffs fail early. |

## Completion gate

Do not report `done`, `fixed`, `verified`, `tests pass`, `ready`, or `mergeable` unless all applicable boxes have fresh evidence:

- [ ] `Done means` and `Keep` are explicit.
- [ ] Repository instructions, relevant glossary/ADR, and issue/spec sources were checked.
- [ ] Existing behavior was investigated before adding code.
- [ ] A focused failing test or tight feedback loop existed before the production fix.
- [ ] Relevant tests and checks ran after the final edit.
- [ ] The verification ledger contains command output and exit codes.
- [ ] An independent verifier inspected the final result.
- [ ] The final diff was reviewed from a resolved, non-empty fixed point.
- [ ] Security gates and checklist were completed when applicable.
- [ ] Issue/PR/retro closeout is complete when applicable.

If a box is not applicable, mark it `N/A` with the reason. If it is unknown, stop the completion claim and resolve it.

## Repository API bug example

For a request such as “fix stale search results,” the workflow output should look like this before claiming completion:

```text
Done means: a slower response from an older search request cannot overwrite the latest query's results; the regression test fails before the fix and passes after it; the focused test, relevant e2e test, and applicable suite pass.
Keep: the existing GET /products contract, active-product filtering, stable ordering, session-cookie authentication, same-origin /api routing, and unrelated search behavior.

Source of truth checked:
- AGENTS.md
- GLOSSARY.md and relevant docs/adr/
- the originating issue/spec
- app/routers/products/list_products.py
- tests/products/integration/test_products_api.py
- e2e/tests/guest/search-epoch.spec.ts

Evidence ledger:
- `uv run pytest tests/products/integration/test_products_api.py -q` → RED before the fix, GREEN after it.
- `cd e2e && pnpm exec playwright test tests/guest/search-epoch.spec.ts` → pass.
- `git diff --check` → exit 0.

Independent verifier: fresh review checked the request-order invariant, regression test strength, changed files, and final outputs.
Final review: fixed point resolved; Standards and Spec axes reviewed separately.
```

The paths and commands in this example are a shape to adapt after reading the current repository. They are not permission to claim that any command passed without fresh output.
