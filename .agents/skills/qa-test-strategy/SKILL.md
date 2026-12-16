---
name: qa-test-strategy
description: Use when a feature, bug fix, API, UI journey, data change, or integration needs a risk-based test matrix before writing test cases, especially when teams may over-test every category or cover only the happy path.
---

# Risk-based test strategy

Use this skill to decide **what needs testing and why** before deciding how many test cases to write. It is a test-planning skill, not a test runner and not a replacement for `test-driven-development`, `security-and-hardening`, `systematic-debugging`, `verification-before-completion`, or `pstack-workflow`.

## The output contract

Produce exactly three scopes:

1. **Basic** — check for every behavior change.
2. **Conditional** — include when an observable system characteristic triggers it.
3. **Extra risk** — include when impact, SLA, release, or dependency-failure risk justifies it.

For every relevant testing dimension, output:

| Scope | Testing dimension | Status | Reason | Representative scenario | Test level | Oracle | Existing coverage |
|---|---|---|---|---|---|---|---|
| Basic / Conditional / Extra risk | `<dimension>` | Required / Optional / N/A / Unknown | `<why>` | `<smallest useful scenario>` | Unit / API / Integration / E2E / Load / Security | `<observable pass condition>` | `<file, test, helper, or none>` |

`N/A` requires a concrete reason. `Unknown` means a requirement, risk, or oracle is missing and must be clarified; never invent an SLA, load profile, or recovery promise.

The matrix is a coverage map. It is not a test-case count and not evidence that tests have run.

## Scope 1: Basic

Check these dimensions for every behavior change:

- **Functional / happy path** — the main valid behavior succeeds.
- **Negative** — each distinct expected failure branch behaves correctly and leaves the right side effects.
- **Boundary** — use equivalence partitions and representative edges: below minimum, minimum, valid middle, maximum, above maximum. Do not enumerate every value.
- **Empty / null** — empty collections, missing optional values, nulls, and no-result states where they have distinct meaning.
- **Invalid input** — malformed type, format, enum, identifier, or payload.
- **Regression** — mark affected existing cases that protect previously working or previously broken behavior. Regression is a purpose label, not a separate duplicate test category.

One case may cover multiple Basic dimensions. For example, `quantity=0` can be `Boundary + Invalid + Negative + Regression` when the same oracle and risk apply.

## Scope 2: Conditional

Add a dimension only when its trigger is true:

| Trigger | Dimension | Representative question |
|---|---|---|
| The route or resource requires a session | Authentication | What happens unauthenticated? |
| A user, role, tenant, or resource owner matters | Authorization | Can the caller access only what they are allowed to access? |
| The change writes data | Persistence | Are commit, rollback, and no-partial-side-effect invariants preserved? |
| Data moves through statuses | State transition | Are allowed and forbidden transitions correct? |
| A retry or duplicate submission can repeat a side effect | Idempotency | Does repeating the same operation produce one logical effect? |
| Multiple actors can update shared state | Concurrency | Is the invariant preserved under a real race? |
| An API, event, schema, or frontend caller consumes the result | Contract / compatibility | Do old and new consumers still agree on shape and semantics? |
| The application calls HTTP, DNS, a provider, or another network dependency | Network failure | What do timeout, connection failure, 429, 5xx, and recovery do? |
| The changed behavior crosses a user-visible multi-step flow | E2E | Does the real journey reach the expected final result? |
| A database schema or migration changes | Migration / rollback | Do upgrade, compatibility, and recovery paths hold? |

Do not add a dimension merely because its name appears in the feature description. Tie it to an observable trigger in the change or the system.

## Scope 3: Extra risk

Add these only when the stated risk, SLA, release gate, or operational impact requires them:

| Dimension | Trigger | Required input |
|---|---|---|
| Security abuse | Untrusted input, authentication/authorization, sensitive data, payments, file paths, external URLs, or a new integration | Threat model and abuse cases; use `security-and-hardening` |
| Performance / load | A latency/throughput target, hot path, traffic increase, or capacity concern | Workload, duration, concurrency, SLI/SLO/SLA, and pass threshold |
| Resilience / recovery | Redis, database, worker, provider, queue, or deployment failure can affect correctness or availability | Failure mode, bounded retry/fallback, recovery oracle |
| Chaos / fault injection | Multiple or random dependency failures are an explicit goal | Fault model, isolation, and stopping condition |
| Observability | A production-critical flow needs diagnosis or alerting | Required log/metric/trace fields without secrets or unnecessary PII |
| Disaster recovery | Backup, restore, restart, or data-loss objective is in scope | RTO, RPO, recovery procedure, and data-integrity oracle |

If performance targets are absent, use `Unknown`, not a guessed p95. If a dimension has no trigger, use `N/A` with the reason.

## Choose cases without multiplying rows

After classifying dimensions, create the smallest representative set that covers:

1. each distinct business branch;
2. each important boundary partition;
3. each high-risk abuse case;
4. each required user journey;
5. each changed contract or persistence invariant.

Use these rules:

- One case may carry multiple dimensions.
- Parameterize cases with the same oracle and risk, such as `0`, `-1`, and `max+1` when they share validation behavior.
- Split cases when the business branch, oracle, test level, or security risk differs.
- Keep high-risk abuse cases separate even when they return the same status code.
- Reuse existing tests, fixtures, helpers, seed data, and E2E journeys before creating new ones.
- Do not require a fixed number of tests per dimension.
- Do not create a second happy-path E2E that proves the same journey through the same entry point.

The result should be a **scenario list**, not a category-by-category test backlog:

```text
Scenario: payment provider timeout during checkout
Dimensions: Network failure, Resilience, Persistence
Level: Integration
Oracle: order remains payable; no duplicate payment; retry is bounded
Existing coverage: <path or none>
```

## Keep test levels distinct

- **Unit**: pure logic and validators.
- **API**: endpoint status, response shape, input and auth contract.
- **Integration**: database, Redis, worker, queue, provider, transaction, or concurrency behavior.
- **E2E**: a real user journey across the relevant frontend and service boundaries.
- **Load**: a defined workload and performance threshold, commonly Locust.
- **Security**: abuse behavior and security invariants; use the repository security skill.

`Functional`, `Security`, `Performance`, and `Resilience` describe **what risk or behavior** is tested. `API`, `Integration`, `E2E`, and `Load` describe **where/how** it is tested. `Regression` describes **why it is being rerun**. Keep these axes separate.

## Existing coverage first

Before proposing a new case:

1. Search the current routes, modules, callers, fixtures, tests, E2E specs, performance scripts, and CI commands.
2. Find the narrowest existing test that already proves the behavior.
3. Reuse it or mark the new case as a gap; do not duplicate it because it belongs to another dimension.
4. Check whether coverage documents are stale before treating a listed gap as real.

For this repository's checkout flow, the existing evidence includes:

- `tests/orders/integration/test_cart_api.py` — cart and checkout basics, empty cart, stock boundaries, auth, and side effects.
- `tests/orders/integration/test_cart_checkout_selection.py` — selected-item checkout and unselected cart preservation.
- `tests/orders/integration/test_order_stock_race.py` — database-level barrier race; this is stronger evidence for stock correctness than browser `Promise.all`.
- `tests/orders/integration/test_order_cancel.py` — cancellation state machine and outbox behavior; inspect whether inventory restoration is asserted before adding a case.
- `tests/payments/test_payment_flow.py` — payment happy path, replay, tampering, order binding, ownership, expiry, invalidation, and provider decline/retry.
- `e2e/tests/shopper/checkout-journey.spec.ts` — complete checkout UI journey.
- `e2e/tests/shopper/payment-resilience.spec.ts` — payment failure and retry journeys.
- `e2e/api/orders.ts` — reusable order and payment setup helpers.
- `perf/locustfile.py` — mixed traffic with a checkout/payment task; it is not automatically a checkout p95 gate.

These paths are examples of existing coverage, not a command to run all of them for every change.

## Checkout example

For a normal selected-item checkout change, a compact output could be:

| Scope | Dimension | Status | Representative scenario | Level | Oracle | Existing coverage |
|---|---|---|---|---|---|---|
| Basic | Functional | Required | Checkout selected item while another remains in cart | API integration | Order contains selected item; stock decrements once; unselected item remains | `test_cart_checkout_selection.py` |
| Basic | Negative + Empty | Required | Checkout an empty cart | API | Rejection; no order; no stock side effect | `test_cart_api.py` |
| Basic | Boundary + Invalid | N/A unless quantity/input logic changed | Test below/at/above allowed quantity | API | Correct validation response and no side effect | `test_cart_api.py` |
| Basic | Regression | Required | Rerun affected existing checkout/payment cases | API/E2E | Existing contract remains green | Relevant existing tests |
| Conditional | Auth / Authorization | Required when route or ownership changes | Unauthenticated and non-owner access | API | Correct rejection without data leak | cart/order access tests |
| Conditional | Persistence / State / Idempotency | Required when transaction, status, cancel, or duplicate submission changes | Payment failure or repeated checkout | Integration | No partial order; one logical side effect | payment/order tests; inspect gaps |
| Conditional | Concurrency | Required when stock SQL, transaction, or order creation changes | Two buyers compete for stock=1 | Integration | Exactly one success, one conflict; final stock is 0 | `test_order_stock_race.py` |
| Conditional | Network / E2E / Contract | Required only for changed dependency, user journey, or response shape | Provider timeout; full checkout UI; changed API response | Integration/E2E/API | Contract-specific recovery and final state | payment resilience / checkout journey |
| Extra risk | Security abuse | Required when input, token, auth, payment, or integration boundary changes | Replay, tamper, cross-order receipt | Security/API | Rejected; no unauthorized state change | `test_payment_flow.py` |
| Extra risk | Performance / Load | Unknown without workload and SLA | Defined checkout workload | Load | p95/error/throughput thresholds from requirement | `perf/locustfile.py` is manual/mixed |
| Extra risk | Resilience / Recovery | Required for worker, Redis, provider, or deployment changes | Dependency failure and recovery | Integration/deployment | Bounded failure, safe state, successful recovery | worker/network/deployment tests |

This example deliberately does not create one test per row. It selects existing representative cases and adds only a case for a real gap.

## Handoff to implementation skills

After producing the matrix:

- use `test-driven-development` to write each new behavior test RED first;
- use `security-and-hardening` for threat modeling and abuse cases;
- use `systematic-debugging` for an existing failure or flaky test;
- use `pstack-workflow` to maintain the broader evidence and review gates;
- use `verification-before-completion` before claiming tests or coverage pass.

A matrix is not a test result. Every claimed pass still needs fresh command output, exit code, and an applicable verifier.

## Common mistakes

- Treating every matrix row as a separate test case.
- Repeating the same happy path in unit, API, integration, and E2E without a different oracle.
- Calling E2E a testing dimension instead of a test level.
- Calling Regression a test type instead of a purpose label.
- Inventing performance thresholds without an SLA/SLO/workload.
- Treating a coverage document as newer than the actual tests.
- Using browser concurrency to replace a database concurrency test.
- Testing every SQL injection string when one behavior-level abuse case plus a parameterization review is sufficient.
- Marking a dimension N/A without a reason, or Unknown without an action to clarify it.
