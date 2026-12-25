# E2E 覆蓋矩陣 — backend-lab

> 2026-12-24 盤點 ｜ pytest **349**（343 unit/integration/PBT/OpenAPI + 6 deployment）｜ Playwright E2E **41**（24 檔，按身份分組）｜ Runtime Agentic E2E **3** ｜ QA Guard **27**
> 用法：空白格／`✗` = 測試缺口 = roadmap 來源。每補一個格子在這裡劃掉。

## 功能 × 測試層矩陣

| # | 功能旅程 | pytest | Playwright E2E（確定性 PR 閘門） | Runtime Agentic E2E | fuzzing | 備註 |
|---|---|:---:|:---:|:---:|:---:|---|
| F1 | 註冊（含重複/密碼不符） | ✓ | ✓ `auth` + `duplicate-signup` + `signup-mismatch` | ✓（併入結帳旅程） | 部分 | |
| F2 | 登入 / 登出 / session | ✓ | ✓ `auth` + `logout-journey` ×2 | — | 部分 | 登入限流 429 已宣告 |
| F2b | demo 探索（唯讀 admin） | ✓ | ✓ `demo-journey` | — | 部分 | |
| F3 | 訂單列表（會員） | ✓ | ✓ `orders` | — | 部分 | |
| F4 | 建立訂單（原子扣庫存） | ✓ | ✓ `concurrent-order`（race） | — | 部分 | e2e 為 Promise.all 賽跑，非 Barrier 級 |
| F5 | 訂單詳情 / 取消 / 過期防禦 | ✓ | ✓ `cancel-order` | — | 部分 | 過期 worker 有 pytest + 狀態機 PBT |
| F5b | **付款失敗 → 重試** | ✓ decline journey | **✓** `payment-retry` | — | — | provider decline → unpaid → retry → paid |
| F5c | **訂單詳情 Pay strip** | —（無後端新邏輯） | **✓** `payment-retry` | — | — | PayOrderModal 三步，已補齊 |
| F5d | **雙分頁競爭（同訂單）** | ✓（intent 失效鏈） | **✓** `dual-tab-payment` | — | — | 實測抓出並修復雙重收款 TOCTOU（issue #6） |
| F6 | **API 健康監控** | ✓ | **✓** `api-health`（admin） | — | — | L1 fast-track + Gate 2 獨立審查補齊 |
| F7 | **改密碼撤銷全 session** | ✓ + PBT | **✓** `password-revoke` | — | — | 改密後舊 session 失效驗證 |
| F8 | Admin 訂單管理 | ✓ | ✓ `admin.spec` | — | 部分 | |
| F9 | Admin 使用者管理 | ✓ | ✗ | — | 部分 | ← 可選 |
| F10 | 角色化 UI 守衛 | ✓ | ✓（demo/auth/api-health） | — | — | |
| F11 | 通知系統（SSE + bell） | ✓ | ✓ `notification-bell` | — | — | 曾抓出一個月前的 outbox poison pill |
| F12 | 目錄與關注（follow） | ✓ | ✗ | ✓ `storefront-discovery`（搜尋與價格語意萃取） | 部分 | ← follow 旅程可選 |
| F13 | 購物車 | ✓ | ✓ `cart-stock-limit` | ✓ `checkout-journey` | 部分 | |
| F14 | 結帳與付款三步 | ✓ | ✓ `checkout-journey` | ✓ `checkout-journey` | 部分 | 確定性 PR 閘門 + Nightly 語意回歸對照 |
| F14b | 金流異常（invalid receipt / already paid / cancelled pay） | ✓ | ✓ `payment-resilience` ×3 | — | 部分 | |
| F14c | provider decline（sandbox） | ✓ decline journey | **✓** `payment-retry` | — | — | 與 F5b 同旅程覆蓋 |
| F15 | 分類管理（admin CRUD/reorder） | ✓ | ✗ | — | 部分 | ← 可選 |
| F16 | 會員中心 | 部分 | ✗ | — | — | 前端路由為主，風險低 |
| F17 | Dashboard stats | ✓ | ✗ | — | 部分 | ← 可選 |
| F18 | 通知管理 admin UI | ✓ | ✗ | — | 部分 | ← 可選 |
| F19 | About 頁 | — | — | — | — | 靜態展示，風險低 |
| F20 | 訪客 beacon 計數 | ✓ | ✗ | — | — | pytest 蓋 beacon 契約 |
| F21 | 全域 404 | ✓ | ✓ `notfound` ×3 | — | — | |
| — | 弱網/斷網韌性 | — | ✓ `network-resilience` ×3 | — | — | |
| — | 登入限流 429 | ✓ | — | — | 部分 | Redis 邊界/並發有 pytest |

## 非功能與 Agentic 測試層

| 維度 | 現況 | 缺口 / 下一步 | 優先級 |
|---|---|---|---|
| 契約門禁（OpenAPI 宣告） | ✓ `tests/openapi`（5 tests） | — | — |
| Property-Based Testing | ✓ Hypothesis（`tests/pbt/`：訂單狀態機、密碼雜湊、付款 token） | — | — |
| Schema fuzzing | ✓ Schemathesis（本地手動，抓過 24 個真 500 並已修復） | 排程自動跑 + 報告 issue | 中 |
| 壓測（k6 / Locust） | ✓ `perf/load.js`、`perf/spike.js`、`perf/locustfile.py` | 接入 staging post-deploy k6 smoke 門禁 | 高 |
| 部署後驗證 & 回滾 | ✓ Staging & AWS 共用 composite actions（immutable image + 4 workers + outbox 滯留 + smoke + 自動回滾） | 定期健康巡檢排程 | 中 |
| **Authoring-time Agentic E2E** | ✓ `e2e-feature` 六階段閉環 + `draft/` 隔離 + `lint-spec` + `qa-guard` + 獨立 `e2e-review` + `docs/qa-kb.md` | — | — |
| **Runtime Agentic E2E** | ✓ `@e2e-dev/web` 確定性 `auth.setup.e2e.ts` + 3 條語意旅程 + `retries: 0` + `secrets` 遮蔽 + `maxInputTokens: 20_000` + `summarize-usage.mjs` 成本表；週一至六 `strict-cache`（0 token 重播）、週日 `record` 刷新快取 + 無腳本 `e2e explore --session shopper` | 視需求擴充 `--changed-since origin/main` 探索 | 中 |
| **UI Property Fuzzing (Bombadil)** | ✓ `@antithesishq/bombadil` 0-token 自主探索（`e2e/bombadil/storefront.bombadil.ts`：預設健康檢查 + 6 條領域 UI 不變量 + Nightly `--swarm` 排程） | 擴充登入後會員/購物車狀態機不變量 | 中 |
| Chaos（停容器等真實故障） | ✗ | 需 serial 隔離，勿進平行 suite | 低 |
| 覆蓋率 | pytest in-process coverage（CI Summary） | vitest `--coverage` 未開 | 低 |

## 結論（面試 30 秒版）

> 我們把自動化分成「**確定性 PR 閘門**」與「**非同步 Agentic / 壓測巡檢**」兩層：
> 1. **PR 閘門（0 token、快、禁 retry-until-green）**：343 條 pytest（含 Hypothesis 狀態機 PBT 與 OpenAPI 契約門禁）+ Vitest/vue-tsc + 41 條依身份分組的 Playwright E2E（由 Authoring-time Agentic 閉環搭配 `lint-spec` 與獨立審查產出）+ 單一 `CI Gate` Required Check。
> 2. **部署後與夜間防線**：Staging/AWS 共用 composite actions 驗證不可變映像檔、4 個背景 worker、outbox 滯留與通知管線探針，失敗自動回滾；夜間跑受預算約束的 Runtime Agentic E2E（`strict-cache` 重播 / `live` 語意萃取 / `e2e explore` 探索）。
> 3. **實戰戰績**：拒絕重試 flaky test 挖出一個月前的 outbox poison pill、F5d 雙分頁競爭 E2E 抓出雙重收款 TOCTOU（issue #6）、Schemathesis 抓出 24 個真 500。
