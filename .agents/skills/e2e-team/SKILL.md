---
name: e2e-team
description: |
  Team E2E testing conventions, writing rules, and the three hard rules for test maintenance.
  Use before writing, reviewing, or healing any E2E test in e2e/.
---

# E2E Team Conventions

## 硬規則

1. **UI 改版才准修 locator**：只有當 UI 確實改版（元素搬家、改名、多一步）時才准修改 locator，且必須附上 trace 或 snapshot 證據。
2. **行為對不上就停手上報**：若應用程式行為與預期不符，立即停手、上報並開 GitHub issue；**不准**放寬斷言或修改預期來遷就壞行為。
3. **拿不準當疑似 bug**：無法確定是測試問題還是產品 bug 時，一律當作疑似 bug 處理；修復不自動生效，須經人審過才可 merge。

## 寫法鐵律

- **一測試一行為**：每個 `test()` 只驗證一個明確的業務行為或使用者旅程。
- **結尾必有 `expect`**：每個測試結尾必須有明確的可觀察斷言。
- **重用 POM**：所有頁面互動封裝在 `e2e/tests/pages/*.page.ts`，spec 內禁止裸 `page.locator('#...')`。
- **對帳 API**：關鍵狀態變更使用 `page.waitForResponse()` 驗證後端回應狀態與 payload。
- **動態資料不寫死**：避免寫死會衝突的測試資料（如重複 email、固定訂單號）。
- **只打測試環境**：禁止對 production 或未授權的外部服務執行寫入操作。
- **快迭代**：修測試時使用 `pnpm --dir e2e exec playwright test tests/x.spec.ts:行號` 快速驗證，勿調高 `--timeout` 遮蓋問題。

## 草稿區（Day 18）

- 探索期／試錯期產生的測試腳本**只准放 `e2e/draft/`**（gitignore，不進版控）；正式區 `tests/` 永遠只存在通過全部關卡的 spec。
- **轉正條件（缺一不可）**：草稿連跑 3/3 綠 ＋ `pnpm --dir e2e lint:spec` 0 違規 ＋ `e2e-review` Pass ＋ 人拍板 → 才搬進 `tests/<身份目錄>/`（POM 進 `tests/pages/`），搬完重跑 3/3 再 commit。
- 草稿跑法：`pnpm --dir e2e exec playwright test --config=playwright.draft.config.ts draft/<file>`（見 `e2e/draft/README.md`）。

## 知識庫強制點（Day 19 階段 4）

- **執行 healer / review 前必查 `docs/qa-kb.md`**：先對舊雷再診斷，很多新失敗是舊雷的新症狀。
- **結束必寫**：發現新雷（症狀與真因不一致）→ 起草條目給人看，**人拍板後才寫入**；無新雷 → 只回報「已查 kb，無新雷」，不改檔案。
- kb 條目格式：症狀／初判／真因／修法。機敏留白：合約、法務、個資、密碼不進庫。

## Runtime Agentic E2E（`*.e2e.ts`）雙軌規則

- **明確分軌**：PR Gate 只跑 0 token、100% 確定性的 Playwright（`*.spec.ts`）；Runtime Agentic E2E（`@e2e-dev/web` 的 `*.e2e.ts` 與 `e2e explore`）只走夜間／手動排程（`.github/workflows/agentic-e2e-nightly.yml`），不擋 PR。
- **反 Flake 紀律一致**：`e2e.config.ts` 與 `playwright.config.ts` 同樣維持 `retries: 0` 與 `video: 'retain-on-failure'`，嚴禁在 CI 設 retry 掩蓋問題。
- **憑證與 Replay Cache 規範**：
  - 測試密碼一律透過 `e2e.config.ts` 的 `secrets`（`SecretProvider`）注入並在測試內以 `secrets.get(...)` 傳入 `params`，嚴禁明碼寫死。
  - 每次執行會變動的參數（如帶 timestamp 的 email）必須用 `unique(...)` 包裝，且指令內使用 `{placeholder}`，否則 replay cache 永遠無法命中。
- **硬性成本護欄**：`e2e.config.ts` 與單步 `agent.act` 必設 `maxDuration`、`maxSteps`、`maxModelCalls`、`maxInputTokens` 上限，避免模型迴圈燒費。
- **同享靜態檢查層**：`lint-spec.mjs`、`tsc --noEmit`、`eslint` 同時納管 `*.e2e.ts` 與 `e2e.config.ts`；新增或修改後必跑 `pnpm --dir e2e run check:spec && pnpm --dir e2e run list:agentic`。

## 驗收標準

- Spec 位於正確的身份目錄（`tests/guest|shopper|admin|all`）。
- `pnpm --dir e2e lint:spec` 0 違規（程式檢查層，轉正前與 CI 都會跑）。
- 目標 spec 連跑 3 次皆為 3/3 綠燈；任何一次失敗視為 flake，須開 issue 追根因，禁止 skip 或 retry-until-green。
