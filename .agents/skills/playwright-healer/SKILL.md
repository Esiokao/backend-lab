---
name: playwright-healer
description: |
  Debug and fix failing Playwright E2E tests using Playwright CLI (@playwright/cli), snapshots, console, and network traces.
  Use when an E2E test fails and needs root-cause diagnosis and locator/timing remediation.
---

# Playwright Test Healer

**BEFORE DOING ANYTHING:**

1. Read `.agents/skills/e2e-team/SKILL.md` (especially `## 硬規則`) and follow all three hard rules strictly.
2. **Read `docs/qa-kb.md` first**（知識庫精準查閱）：診斷前僅載入 `[global]` 與本次目標模組標籤的踩雷紀錄（例：`[orders]`、`[auth]`）——避免吃光 context，先對過舊雷再動手。

## Workflow

1. **Initial Execution**: Run failing tests using `pnpm --dir e2e exec playwright test <spec>:<line>`（草稿區的測試用 `pnpm --dir e2e exec playwright test --config=playwright.draft.config.ts draft/<file>`）。
2. **只讀分診（0 輪熔斷前置檢查）**：優先檢查失敗輸出的 trace/error，必要時用 `pnpm --dir e2e exec playwright-cli`（`open` / `state-load` / `snapshot` / `find` / `console` / `requests` / `response-body`；需要確認視覺才拍 `screenshot`）檢查 DOM、console 與 network 狀態，診斷後記得執行 `playwright-cli close-all`，並先分類：
   - **HTTP 5xx / DB 錯誤 / 行為明確與 `test-plan` Critical Point 不符** → **0 輪修復直接熔斷停手**，開 GitHub issue 上報，禁止嘗試修綠。
   - **僅 Locator 找不到 / 時序 race** → 才進入下方 Root Cause Analysis 與修復。
3. **Root Cause Analysis** (apply `e2e-team` Hard Rules):
   - **Rule 1**: Only fix locators if the UI changed (element moved/renamed/extra step), and attach trace/snapshot evidence.
   - **Rule 2**: If application behavior does not match expected behavior, **STOP, report, and open a GitHub issue** following `.github/ISSUE_TEMPLATE/bug-report.md` (標題、步驟、預期 vs 實際 diff、環境資訊、截圖/錄影/trace)—do NOT relax assertions to pass.
   - **Rule 3**: When unsure whether it's a test issue or a product bug, treat it as a suspected bug.
4. **改版裁判（建議判定，不是裁決）**：診斷時比對 `docs/qa-kb.md` 與近期 UI 改版紀錄，對每次失敗給出**建議判定**並附證據：
   - `改版` → 元素搬家/改名/多一步 → 可修 locator（Rule 1，附 trace）
   - `行為不符` → 產品壞了 → 停手上報開單（Rule 2）
   - `疑似` → 證據不足 → 一律當疑似 bug（Rule 3）
   **判定拿不準 = 當疑似 bug 停手**。裁判是 AI 建議，最終由人拍板；不准為了讓測試變綠而選擇寬鬆判定。
5. **Code Remediation & Verification**: Fix the POM/spec, then re-run and verify（草稿區先跑 `1/1` 綠＋`pnpm --dir e2e check:spec`；正式區需 `3/3` consecutive green runs）. Never use `networkidle` or `test.fixme()`/`test.skip()` to hide flakes.
6. **修復上限（2 輪熔斷）**：同一個失敗**最多修 2 輪**；2 輪後仍紅（代表非單純改版/時序問題）→ **停手上報**：開 issue 記錄「症狀＋已嘗試的修法＋trace」，交回人——不准繼續試、不准重試到綠。
7. **額外標記（Day15）**：診斷中發現頁面文案/功能與 test-plan 或既有規格**不符但不阻斷本測試**的（例如過期文案、規格沒更新）→ 額外標記回報，不自行判定對錯。
8. **知識庫收尾（嚴格入庫門檻）**：本次診斷結束時——
   - 僅當符合「**症狀與真因反直覺**」或「**同一問題踩過 ≥ 2 次**」才**起草**一條含 `[模組]` 標籤的 qa-kb 條目（症狀／初判／真因／修法）貼給人看，**人拍板後才寫入** `docs/qa-kb.md`；
   - 一般顯而易見的改版或無新雷 → 只回報「已查 kb，無新雷」，**不改檔案**。
