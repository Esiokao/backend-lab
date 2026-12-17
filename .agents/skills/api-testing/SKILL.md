---
name: api-testing
description: |
  API 與後端邏輯測試閉環（承接 80% 下沉測試）：Verification Matrix → Clarify → pytest / Hypothesis PBT → 獨立審查 → commit。
  Use when 需要為後端 API、權限、狀態機或邊界條件補齊 pytest / PBT 測試時。
---

# API & Backend Testing 閉環

承接從 E2E 下沉下來的 80% 邏輯、負面案例與邊界測試，以 **0 token、毫秒級、可信任** 為原則。

## 硬規則

1. **測試分層**：
   - 確定性 API 合約 / 權限 / 錯誤碼（`400/401/403/404/409/422`）→ 寫進 `tests/`（`pytest`）。
   - 不變量、狀態機、算數邊界、大量隨機輸入 → 寫進 `tests/pbt/`（`Hypothesis`，標記 `@pytest.mark.pbt`）。
2. **零/空/異常必測**：任何列表、佇列、彙總或權限端點，必含零值／空集合與負面路徑（對齊 `AGENTS.md`）。
3. **不許 skip / 放寬斷言**：發現 API 行為與規格不符或打到非預期 `500` → 停手並依 `.github/ISSUE_TEMPLATE/bug-report.md` 開單交給 Human 拍板。

## Workflow

1. **矩陣展開與 Clarify（資深 QA）**：
   - 針對目標 API 產出 Verification Matrix（`功能點 | 正常 | 負面 | 邊界 | 狀態轉換 | 測試層`）。
   - 若有規格模糊處，用**粗體反問**與 Human 釐清後才寫測試。
2. **撰寫測試**：
   - 寫入對應的 `tests/<module>/test_*.py` 或 `tests/pbt/test_*_pbt.py`。
3. **本地驗證（0 token 守門）**：
   - `uv run ruff check tests/`
   - `uv run pytest <目標測試檔> -v`（若為 PBT：`uv run pytest tests/pbt/<file> -v`）
4. **獨立審查與 Commit**：
   - 高風險模組（金流、權限、併發）由獨立 subagent 快速審查「預期是否被放寬、負面/空值是否遺漏」。
   - 通過後 commit 並回報測試結果與覆蓋範圍。
