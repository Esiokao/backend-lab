# QA Knowledge Base (`docs/qa-kb.md`)

> **機敏留白聲明**：合約細節、法務條款、個人資料（PII）、帳號密碼與 `.env` 內容**嚴禁**寫入本知識庫。

## 踩雷紀錄

### 1. Outbox poison pill 躲在 flaky bell test 後
- **症狀**：通知鈴鐺（bell）E2E 測試偶發失敗，初看像前端輪詢時序問題。
- **初判**：疑似 flaky test，容易被誤判為重試即可通過。
- **真因**：一個月前的 outbox poison pill 卡住佇列，導致後續事件延遲或失敗（見 `AGENTS.md` 2026-12-15 紀事）。
- **修法**：嚴禁對 flaky test 使用 skip 或 retry-until-green；必須追查 DB/outbox 狀態與 log 找根因，並補齊 dead-letter 機制。

### 2. `networkidle` re-render race
- **症狀**：使用 `waitForLoadState('networkidle')` 後立即點擊或斷言，偶發元素 detach 或狀態未更新。
- **初判**：網路已靜止，頁面應該已穩定。
- **真因**：Vue/SPA 在 API 回應後仍有非同步 re-render，且背景輪詢/SSE 會干擾 `networkidle` 判定（見 `git log 37b6c09 / fe47e81`）。
- **修法**：改用明確的 `page.waitForResponse()` 搭配語意化 locator 的 web-first assertion（`await expect(locator).toBeVisible()`）。
