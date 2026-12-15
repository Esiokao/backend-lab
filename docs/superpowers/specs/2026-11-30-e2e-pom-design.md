# E2E Page Object Model 重構 — 設計

日期:2026-11-30
狀態:已核准(使用者選 A)

## Intent / why

19 個 e2e spec(906 行)只有 1 個 page object;selector 散落重複
(`.product-card`、`Search products`、`a[aria-label="Cart"]`、`Pay $`…)。
UI 流程 helpers(`signupViaUi`/`loginViaUi`/`signoutViaUi`)是 free function,
與剛落地的 POM 模式並存。統一成 POM:selector 改一處、測試讀起來是「旅程」而非查詢堆。

## Goals

- 每個被測頁面一個 class,放 `e2e/tests/pages/`(config testDir 已驗證 `.page.ts` 不會被當測試)
- `helpers.ts` 的 3 個 UI 函式收編進對應 page class;API/環境 helpers
  (`provisionShopper`、`clearRateLimit`、`uniqueEmail`、`PASSWORD`)留原地
- 19 個 spec 全改用 page object;行為零變更(純重構)
- fixtures/auth.ts 不動

## Non-goals

- 不改任何斷言語意、不改測試案例本身
- 不動 `api/orders.ts`(API 造資料,不是頁面)
- 不新增測試

## Approaches(已決)

- **A. 完整 POM(選定)**:UI 流程收編進 class,一種寫法。代價:一次動全測試。
- B. 只抽 selector,helpers.ts 原地:小,但兩種風格並存,欠債留著。

## 分工(留給執行者)

- Page classes:`LoginPage`、`StorePage`(擴充現有 StorefrontPage)、`CartPage`、
  `CheckoutPage`、`OrdersPage`、`HeaderBar`(若 header 動作夠多才獨立,否則併入各頁)
- 分批 commit:guest → shopper → admin/all,每批過 pre-commit(tsc/eslint/prettier)
- 驗證:每批 `pnpm exec tsc --noEmit` 等價檢查;最後 stack 起來跑 `pnpm test` 全綠
