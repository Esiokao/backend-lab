# QA Knowledge Base (`docs/qa-kb.md`)

> **機敏留白聲明**：合約細節、法務條款、個人資料（PII）、帳號密碼與 `.env` 內容**嚴禁**寫入本知識庫。
> **入庫與檢索規範**：僅收錄「症狀與真因反直覺」或「踩過 ≥ 2 次」的踩雷；每條須標註模組標籤（如 `[global]`、`[orders]`、`[auth]`），查閱時只載入 `[global]` 與目標模組。

## 踩雷紀錄

### 1. `[global]` Outbox poison pill 躲在 flaky bell test 後
- **症狀**：通知鈴鐺（bell）E2E 測試偶發失敗，初看像前端輪詢時序問題。
- **初判**：疑似 flaky test，容易被誤判為重試即可通過。
- **真因**：一個月前的 outbox poison pill 卡住佇列，導致後續事件延遲或失敗（見 `AGENTS.md` 2026-12-15 紀事）。
- **修法**：嚴禁對 flaky test 使用 skip 或 retry-until-green；必須追查 DB/outbox 狀態與 log 找根因，並補齊 dead-letter 機制。

### 2. `[global]` `networkidle` re-render race
- **症狀**：使用 `waitForLoadState('networkidle')` 後立即點擊或斷言，偶發元素 detach 或狀態未更新。
- **初判**：網路已靜止，頁面應該已穩定。
- **真因**：Vue/SPA 在 API 回應後仍有非同步 re-render，且背景輪詢/SSE 會干擾 `networkidle` 判定（見 `git log 37b6c09 / fe47e81`）。
- **修法**：改用明確的 `page.waitForResponse()` 搭配語意化 locator 的 web-first assertion（`await expect(locator).toBeVisible()`）。

### 3. `[orders]` `/app/orders` 的 Pay 按鈕實為 `link`（導向 `/app/orders/{id}?pay=1`）
- **症狀**：在 `OrdersPage` 表格列用 `getByRole('button', { name: /^Pay$/i })` 找不到元素；且進入付款彈窗後，`.status-badge` 不在 `<tr>` 內。
- **初判**：以為頁面沒載入或訂單未出現。
- **真因**：`Pay order {id}` 是導向訂單詳情頁 `?pay=1` 的 `<a role="link">`，開啟彈窗後 URL 已切換至詳情頁（見 F5b/F5c 試點）。
- **修法**：使用 `getByRole('link', { name: 'Pay order ${orderId}' })`，並在詳情頁直接斷言 `page.locator('.status-badge')`。

### 4. `[notifications]` Worker 報 `LookupError: Order not found` 是 e2e 清庫連動，非 bug
- **症狀**：notifications worker log 反覆出現 `LookupError: Order not found: {id}`，對應 outbox 事件重試後標 `failed`（dead-letter），Redis 裡堆積失敗 job。
- **初判**：疑似訂單被誤刪或 worker 查錯 DB，想開 issue 修。
- **真因**：`e2e/cleanup.sql` 刪 `users` → 訂單 `ON DELETE CASCADE` 消失，但同交易寫入的 `order_created` outbox 事件還在 → worker 找不到 referent。屬設計內止損：dispatcher 重試 10 次（`MAX_DISPATCH_ATTEMPTS`）後 dead-letter，通知對已刪訂單本來就該放棄（2026-12-16 確認 pending=0）。
- **修法**：不修——確認事件已 dead-letter 即可；只有「事件一直 pending／重撈不進 dead-letter」才是真毒丸（見第 1 條）。
