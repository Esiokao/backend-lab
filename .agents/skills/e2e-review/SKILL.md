---
name: e2e-review
description: |
  Independent E2E PR/diff review checklist.
  MUST be run in a fresh session that has not seen the authoring conversation.
---

# E2E Independent Review

**重要**：此審查須在**沒看過 authoring 對話的獨立乾淨 context**（新 session 或隔離 `subagent`）執行，只提供「這次改動（diff）＋ `test-plan` ＋ 規範」。

## 審查清單

1. **預期是否被放寬**：是否有 `expect` 被刪減、改弱、或改寫以遷就異常行為？（對照 `.agents/skills/e2e-team/SKILL.md` `## 硬規則`）
2. **是否踩 `docs/qa-kb.md` 舊雷**：是否出現已知反模式（如 `networkidle`、隱藏的 poison pill、未檢查零值/空狀態）？
3. **是否繞過 POM / 身份目錄**：spec 是否放在正確的 `tests/guest|shopper|admin|all`？是否有裸 `page.locator('#...')`？
4. **Flaky 風險**：有無硬編碼 `waitForTimeout`、race condition、或依賴前一個測試的殘留狀態？
5. **憑證與機敏資訊**：diff 內是否有密碼明碼、token、或讀取 `.env` / `.env.prod` / `.env.e2e`？（`*.e2e.ts` 須改用 `secrets.get(...)`）
6. **程式檢查層與 Agentic 護欄**：確認已通過 `pnpm --dir e2e check:spec`（涵蓋 `lint:spec` ＋ `eslint`，同時掃描 `*.spec.ts` 與 `*.e2e.ts`，必須 0 違規）；若含 `*.e2e.ts` 或 `e2e.config.ts`，額外確認 `retries: 0`、動態參數包 `unique()`、以及 `maxSteps`/`maxModelCalls`/`maxDuration` 預算上限未遭移除。
7. **kb 草稿（若有）**：authoring session 起草的 `docs/qa-kb.md` 條目是否屬實、該入庫（入庫由人拍板）。

## 結論格式

- **結論**：`Pass` / `疑慮` / `Block`
- **唱反調**：指出一個沒人問過但可能出事的風險（例如 CI 環境差異、併發、資料清理）。
- **最終由人拍板**。
