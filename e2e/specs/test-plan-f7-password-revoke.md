# Test Plan: F7 改密碼撤銷全 session

## Verification Matrix

| 功能點 / 動作      | 正常路徑 (Happy)                                             | 負面測試 (Negative)                            | 邊界測試 (Boundary)                         | 狀態轉換與相依性                                | 測試層                      |
| ------------------ | ------------------------------------------------------------ | ---------------------------------------------- | ------------------------------------------- | ----------------------------------------------- | --------------------------- |
| **修改密碼**       | 帶新密碼送出 `PATCH /api/users/{id}` 成功更新                | 密碼長度不足／格式不符回 `422`；非本人回 `403` | 任意 Unicode / 長度 1~72 字元雜湊與驗證一致 | 改完密碼後，該使用者所有裝置 session 撤銷       | `pytest` + `Hypothesis` PBT |
| **多裝置撤銷驗證** | 分頁 A 改密碼後，分頁 B（獨立 session）重整必須導回 `/login` | 未登入或已撤銷 session 不可存取 `/app/account` | —                                           | Session A 改密碼觸發 `revoke_all_user_sessions` | `Playwright E2E`            |

> **Clarify（PO 已確認）**：
>
> - 分頁 A 改完密碼後，本身也要一併驗證登出並導回 `/login`。

## Scenarios (E2E)

### Scenario 1: 跨分頁改密碼後舊 session 失效

- **Preconditions**: 以獨立帳號分別在兩個獨立 browser context（Session A、Session B）登入。
- **Steps**:
  1. 分頁 B 前往 `/app/account`，確認顯示 `My account`。
  2. 分頁 A 前往 `/app/account/edit`，輸入 `New password` 與 `Confirm new password`，點擊 `Change password`。
  3. 等待 `PATCH /api/users/{id}` 回應 `200`。
  4. 分頁 B 重新整理頁面。
- **Critical Points**:
  - `PATCH /api/users/{id}` 回傳 `200`。
  - 分頁 A 改完密碼後導向 `/login`（目前 session 同步登出）。
  - 分頁 B `reload()` 後導向 `/login`，且呼叫 `GET /api/users/me` 回傳 `401`。

## kb 查閱紀錄

- 查閱 `docs/qa-kb.md`（`[global]`），確認不依賴 `networkidle`，改用 `waitForResponse` 搭配 web-first assertion；無新雷。
