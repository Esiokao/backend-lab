# E2E 覆蓋矩陣 — backend-lab

> 2026-11-30 盤點 ｜ 對照 `main@fdf6715` ｜ e2e 35 tests + pytest 325 + OpenAPI 契約門禁 5
> 用法：空白格 = 測試缺口 = roadmap 來源。每補一個格子在這裡劃掉。

## 功能 × 測試層矩陣

| # | 功能旅程 | pytest | e2e | fuzzing | 備註 |
|---|---|:---:|:---:|:---:|---|
| F1 | 註冊（含重複/密碼不符） | ✓ | ✓ auth + duplicate + mismatch | 部分 | |
| F2 | 登入 / 登出 / session | ✓ | ✓ auth + logout ×2 | 部分 | 登入限流 429 已宣告 |
| F2b | demo 探索（唯讀 admin） | ✓ | ✓ demo-journey | 部分 | |
| F3 | 訂單列表（會員） | ✓ | ✓ orders | 部分 | |
| F4 | 建立訂單（原子扣庫存） | ✓ | ✓ concurrent-order（race） | 部分 | e2e 為 Promise.all 賽跑，非 Barrier 級 |
| F5 | 訂單詳情 / 取消 / 過期防禦 | ✓ | ✓ cancel-order | 部分 | 過期 worker 有 pytest |
| F5b | **付款失敗 → 重試** | ✓ decline journey | **✓** `payment-retry` | — | provider decline → unpaid → retry → paid |
| F5c | **訂單詳情 Pay strip** | —（無後端新邏輯） | **✓** `payment-retry` | — | PayOrderModal 三步，已補齊 |
| F5d | **雙分頁競爭（同訂單）** | ✓（intent 失效鏈） | **✗** | — | ← 兩 context 範例：notification-bell |
| F6 | API 健康監控 | ✓ | — | — | admin UI 旅程無 e2e |
| F7 | 改密碼撤銷全 session | ✓ | ✗ | — | pytest 已釘；e2e 可選 |
| F8 | Admin 訂單管理 | ✓ | ✓ admin.spec | 部分 | |
| F9 | Admin 使用者管理 | ✓ | ✗ | 部分 | ← 可選 |
| F10 | 角色化 UI 守衛 | ✓ | ✓（demo/auth 部分） | — | |
| F11 | 通知系統（SSE + bell） | ✓ | ✓ notification-bell | — | |
| F12 | 目錄與關注（follow） | ✓ | ✗ | 部分 | ← 可選 |
| F13 | 購物車 | ✓ | ✓ cart-stock-limit | 部分 | |
| F14 | 結帳與付款三步 | ✓ | ✓ checkout-journey | 部分 | |
| F14b | 金流異常（invalid receipt / already paid / cancelled pay） | ✓ | ✓ payment-resilience ×3 | 部分 | |
| F14c | provider decline（sandbox） | ✓ decline journey | **✗** | — | ← 與 F5b 同旅程可合併 |
| F15 | 分類管理（admin CRUD/reorder） | ✓ | ✗ | 部分 | ← 可選 |
| F16 | 會員中心 | 部分 | ✗ | — | 前端路由為主，風險低 |
| F17 | Dashboard stats | ✓ | ✗ | 部分 | ← 可選 |
| F18 | 通知管理 admin UI | ✓ | ✗ | 部分 | ← 可選 |
| F19 | About 頁 | — | — | — | 靜態展示，風險低 |
| F20 | 訪客 beacon 計數 | ✓ | ✗ | — | pytest 蓋 beacon 契約 |
| F21 | 全域 404 | ✓ | ✓ notfound ×3 | — | |
| — | 弱網/斷網韌性 | — | ✓ network-resilience ×3 | — | 2026-11-30 新增 |
| — | 登入限流 429 | ✓ | — | 部分 | Redis 邊界/並發有 pytest |

## 非功能測試層

| 維度 | 現況 | 缺口 | 優先級 |
|---|---|---|---|
| 契約門禁（OpenAPI 宣告） | ✓ tests/openapi（5 tests） | — | — |
| Schema fuzzing | ✓ Schemathesis（本地手動） | 定期排程 + 報告 issue | 面試後 |
| 壓測（Locust） | ✗ | locustfile 對 products/login/checkout | 高 |
| 監控（post-deploy 巡檢） | 半套（deployment smoke + probe） | cron 排程 + 紅燈報告 issue | 高 |
| Chaos（停容器等真實故障） | ✗ | 需 serial 隔離，勿進平行 suite | 低 |
| 覆蓋率 | pytest 90.8%（in-process） | vitest `--coverage` 未開 | 低 |

## 結論（面試 30 秒版）

> 三個測試維度在跑：例子驅動（pytest 325）、schema 驅動（Schemathesis，抓過 24 個真 500 並已修復）、
> 旅程驅動（e2e 35 條按身份分組）。這張矩陣的空白格就是 roadmap：
> 付款失敗重試旅程、Pay strip e2e、雙分頁競爭是下一批；之後是 Locust 壓測和部署後巡檢排程。
