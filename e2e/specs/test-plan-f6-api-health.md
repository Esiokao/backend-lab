# Test Plan: F6 API 健康監控 (L1 Fast-track)

## Verification Matrix

| 功能點 / 動作              | 正常路徑 (Happy)                                                                               | 負面測試 (Negative)                                 | 邊界測試 (Boundary) | 狀態轉換與相依性 | 測試層           |
| -------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------------- | ---------------- | ---------------- |
| **檢視 `/app/api-health`** | Admin 進入 `/app/api-health`，顯示 `API Health` 與 `Liveness` / `Readiness` 狀態 `Operational` | 非登入或無權限導向由路由守衛處理（已有 `F10` 覆蓋） | —                   | —                | `Playwright E2E` |
| **手動重新整理**           | 點擊 `Refresh` 按鈕觸發 `GET /api/health` 與 `GET /api/ready` 皆回 `200`                       | —                                                   | —                   | —                | `Playwright E2E` |

## Scenarios (E2E)

### Scenario 1: Admin 檢視 API Health 並手動 Refresh

- **Preconditions**: 以 `admin` 身份登入（`.auth/admin.json`）。
- **Steps**:
  1. 前往 `/app/api-health`。
  2. 驗證 `heading "API Health"` 與 `region "API status"` 內的 `Liveness` / `Readiness` 顯示 `Operational`。
  3. 點擊 `Refresh` 按鈕，等待 `/api/health` 與 `/api/ready` 回傳 `200`。
- **Critical Points**:
  - `GET /api/health` 與 `GET /api/ready` 皆回傳 `200`。
  - `region "API status"` 顯示 `Liveness` 與 `Readiness` 狀態為 `Operational`。

## kb 查閱紀錄

- 查閱 `docs/qa-kb.md`（`[global]`），不依賴 `networkidle`，改用 `waitForResponse` 搭配 web-first assertion；無新雷。
