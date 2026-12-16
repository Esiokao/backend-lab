# Test Plan: F5d 雙分頁競爭（同一訂單付款）

**Feature:** F5d — 雙分頁競爭（同訂單）
**Matrix row:** `docs/e2e-coverage-matrix.md` F5d（pytest ✓ intent 失效鏈 / e2e ✗ ← 本 plan 補的就是 e2e 欄）
**Auth Project:** `shopper`（`freshShopperPage` fixture，第二分頁用 `page.context().newPage()` 同一 context 同一身份）
**POMs:** `OrdersPage`（`orders.page.ts`）、`PayOrderModalPage`（`pay-order-modal.page.ts`）
**建議 spec:** `e2e/tests/shopper/dual-tab-payment.spec.ts`（轉正前在 `e2e/draft/`）

## 探索方法與假設

- 本 session 無 browser MCP（`mcp.json` 是 pi harness 的），探索改用**程式碼＋API 契約讀取代**：
  `PayOrderModal.vue`、`lib/payments.ts`（三步封裝）、`app/routers/payments.py`（intent/provider/settle）、
  `app/routers/orders.py::pay_order`、pytest `tests/payments/test_payment_flow.py`。
- Selector 依既有 POM——F5b/F5c 試點（`05188dd`）近日實機驗證過，本 plan 重用不重探。
- Backend 不變量（讀碼推演，S2 依賴它）：
  1. `POST /payment-intent` 只收 **unpaid** 訂單 → 已 paid 回 **400**。
  2. 新 intent 作廢舊的 **pending** intent；`mock-provider` 對非 pending token 回 **409**。
  3. `POST /orders/{id}/pay` 只收 **unpaid** → 第二筆付款回 **400**；receipt nonce 單次。
  4. → 兩邊同時點 Pay：**恰好一邊成功**（被取消 intent 的死在 409，另一邊不受影響；pay 的狀態轉移單次）。

## Scenario 1（主線）：A 分頁付款後，B 分頁的過期 Pay modal 必須優雅失敗並同步狀態

**Starting state:** 同一 shopper 的兩個分頁（同 context）都在 `/app/orders`；訂單 `unpaid`（`createOrder` 造）；**兩邊都已打開同一筆訂單的 PayOrderModal**。

**Steps:**

1. A 分頁：`payModal.submit(orderId)` 完整走完三步 → 等 `POST /api/orders/{id}/pay` 回 **200**。
2. 斷言 A：dialog 關閉、詳情頁 `.status-badge` = `paid`（kb #3：Pay 是 link，submit 後 A 已導航到
   `/app/orders/{id}`，列表 row 不存在——plan 原寫 `orders.expectStatus` 是錯的前提，依 kb #3 修法改）。
3. B 分頁（modal 還開著、是付款前開的）：`submit(orderId)`。
4. 等 B 的 `POST /api/orders/{id}/payment-intent` 回應 → 斷言 **400**（訂單已非 unpaid）。
5. 斷言 B：`payModal.errorMessage(orderId)` 可見且非空；**dialog 仍開著**（失敗不關窗）；不出現成功 toast。
6. B 分頁：Cancel 關 modal → reload → `orders.expectStatus(orderId, 'paid')`、Pay 鈕 `toBeHidden`。
7. API 對帳：`GET /api/orders/{id}` status = `paid`（UI 說謊時的照妖鏡）。

**Critical Points:**

- `waitForResponse` 必須釘住 URL **與** status（只等 URL = 拿到 400 也當成功）。
- **已知敏感耦合（review 建議 2）**：第 4 步把輸家的失敗機制（intent 400）寫死在 HTTP 層。
  若日後前端加了 client-side 守衛（付款前先查狀態、button disabled），B 可能在不發 400 的情況下
  優雅失敗——核心行為對但 `intent400` 等不到。**將來此處紅了，先判讀「行為變了」還是「機制變了」，
  不准直接改斷言讓它過。**
- 第 5 步是本 scenario 的核心：**過期分頁的失敗必須是「可讀的錯誤」而不是靜默成功/崩潰**——
  錯誤元素可見 + dialog 不關 + 沒有 `Order #x paid.` toast。
- 第 6 步覆蓋零/中止路徑：失敗後使用者按 Cancel 是最常見的下一步，不該留下壞狀態。

**Success criteria:** 以上全部斷言通過；訂單終態 `paid` 且只被付過一次。
**Failure conditions:** B 顯示成功（假綠燈＝最嚴重）、B 靜默無反應、狀態不同步、400 變 500。

## Scenario 2（競爭）：兩分頁同時按 Pay——恰好一邊成功

**Starting state:** 同 Scenario 1，但兩邊 modal 都開在 `unpaid` 訂單上，尚未有人付款。

**Steps:**

1. 兩分頁同時 `submit`（`Promise.all`，各自掛 `page.on('response')` 收集 `/api/orders/{id}/pay` 的回應）。
2. 等兩邊都到終態：成功 = dialog hidden；失敗 = errorMessage 可見。
3. 斷言**恰好一邊成功、一邊失敗**（數數，不是「我這邊過了就算過」）。
4. 斷言全場恰好 **一筆** `POST /orders/{id}/pay` 回 200（沒有雙重收款）。
5. 終態：`orders.expectStatus(orderId, 'paid')`；API 對帳 status = `paid`。

**Critical Points:**

- 不變量「恰好一勝」是本測試的靈魂：斷言終態而不是斷言誰先誰後（interleave 順序不可測，結果不變量可測）。
- **若兩邊都失敗 → 不是 flake，是疑似 bug（訂單可能卡在付不出去）**：
  依 `e2e-team` 硬規則 2/3 停手上報開單，不准放寬斷言讓它過。
- 失敗方可能死在不同步驟（intent 400 / provider 409）——兩種都算合法失敗，斷言只認 `errorMessage` 可見。

**Success criteria:** 恰好一勝、一筆 200、終態 paid。
**Failure conditions:** 兩勝（雙重收款）、兩敗（付不出去）、終態非 paid。

## 非目標

- Backend intent 失效鏈本身已由 pytest 蓋（`test_new_intent_invalidates_old_token`、`test_expired_intent_rejected`、nonce 單次）——本 plan 只補 **UI 層**的雙分頁行為。
- 不測 5 分鐘 TTL 過期（pytest 已蓋，且 e2e 等 5 分鐘不划算）。
- 不測跨使用者（他人訂單 404，pytest `test_payment_intent_requires_ownership` 已蓋）。

## kb 查閱紀錄（階段 5，2026-12-16）

- **查閱範圍**：`docs/qa-kb.md` `[global]` ＋ payments/orders 相關條目（#1 flaky 信號、#2 networkidle、#3 Pay 按鈕為 link）。
- **套用紀錄**：
  - #2 → 全程 `waitForResponse`（釘 URL **與** status）＋ web-first assertion，無 networkidle、無 waitForTimeout（`check:spec` 0 違規佐證）。
  - #3 → **首跑即踩中**：S1 原寫 `ordersA.expectStatus`（假設 A 留在列表頁），實際 Pay 是 link、A 已導航到詳情頁 → row 不存在。依 kb #3 修法改為詳情頁直接斷言 `.status-badge`（healer 第 1 輪，locator 類准修）。**已知雷重踩，不需新條目**。
- **新雷判定**：無符合門檻（反直覺真因／≥2 次）的新雷——kb 檔案不動。
- **S2 兩勝 = 產品 bug，不入 kb**（kb 收「測試陷阱」，產品缺陷走 issue）：雙重收款 → **issue #6**（`pay_order` TOCTOU ＋ 建 intent 無鎖競爭，R1/R2），依硬規則 0 輪熔斷停手上報、未放寬斷言。backend 修復（兩處 `with_for_update`）後 S2 轉綠。

## 關卡（e2e-feature 流程的退出條件）

- 草稿（`e2e/draft/dual-tab-payment.spec.ts`）連跑 3 次 3/3 綠
- `pnpm --dir e2e lint:spec` 0 違規
- `e2e-review` 獨立審查 Pass ＋人拍板 → 才轉正進 `tests/shopper/`
