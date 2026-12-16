---
name: playwright-healer
description: |
  Debug and fix failing Playwright E2E tests using test_run, test_debug, and browser snapshots.
  Use when an E2E test fails and needs root-cause diagnosis and locator/timing remediation.
---

# Playwright Test Healer

**BEFORE DOING ANYTHING:**

1. Read `.agents/skills/e2e-team/SKILL.md` (especially `## 硬規則`) and follow all three hard rules strictly.
2. **Read `docs/qa-kb.md` first**（知識庫必查）：診斷前先看踩雷紀錄——很多「新」失敗是舊雷的新症狀（例：看似 flaky 的 bell test 其實是 outbox poison pill）。對過舊雷再動手，診斷成本低一半。

## Workflow

1. **Initial Execution**: Run failing tests using `test_run` (or `pnpm --dir e2e exec playwright test <spec>:<line>`)。草稿區的測試用 `pnpm --dir e2e exec playwright test --config=playwright.draft.config.ts draft/<file>`。
2. **Debug Failed Tests**: Run `test_debug` to pause at the failure point.
3. **Error Investigation**: Use Playwright MCP tools (`browser_snapshot`, `browser_console_messages`, `browser_network_requests`) to inspect the DOM, console, and network state.
4. **Root Cause Analysis** (apply `e2e-team` Hard Rules):
   - **Rule 1**: Only fix locators if the UI changed (element moved/renamed/extra step), and attach trace/snapshot evidence.
   - **Rule 2**: If application behavior does not match expected behavior, **STOP, report, and open a GitHub issue**—do NOT relax assertions to pass.
   - **Rule 3**: When unsure whether it's a test issue or a product bug, treat it as a suspected bug.
5. **改版裁判（建議判定，不是裁決）**：診斷時比對 `docs/qa-kb.md` 與近期 UI 改版紀錄，對每次失敗給出**建議判定**並附證據：
   - `改版` → 元素搬家/改名/多一步 → 可修 locator（Rule 1，附 trace）
   - `行為不符` → 產品壞了 → 停手上報開單（Rule 2）
   - `疑似` → 證據不足 → 一律當疑似 bug（Rule 3）
   **判定拿不準 = 當疑似 bug 停手**。裁判是 AI 建議，最終由人拍板；不准為了讓測試變綠而選擇寬鬆判定。
6. **Code Remediation & Verification**: Fix the POM/spec, then re-run and verify 3/3 consecutive green runs. Never use `networkidle` or `test.fixme()`/`test.skip()` to hide flakes.
7. **修復上限（Day15「自我修復最多 3 次」＋ Day19「修不好＝達上限回報人」）**：同一個失敗**最多修 3 輪**；3 輪後仍紅 → **停手上報**：開 issue 記錄「症狀＋已嘗試的修法＋trace」，交回人——不准繼續試、不准重試到綠。
8. **額外標記（Day15）**：診斷中發現頁面文案/功能與 test-plan 或既有規格**不符但不阻斷本測試**的（例如過期文案、規格沒更新）→ 額外標記回報，不自行判定對錯。
7. **知識庫收尾（必做）**：本次診斷結束時——
   - 有新雷（症狀與真因不一致的案例）→ **起草**一條 qa-kb 條目（症狀／初判／真因／修法）貼給人看，**人拍板後才寫入** `docs/qa-kb.md`；
   - 無新雷 → 只回報「已查 kb，無新雷」，**不改檔案**。
