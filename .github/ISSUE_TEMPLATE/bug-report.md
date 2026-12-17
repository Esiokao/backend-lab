---
name: Bug Report
about: 標準化的自動化測試／人工回報 Bug 模板（Bug 的品質 = 開發的品質）
title: "bug: <模組/功能> — <一句話症狀>"
labels: bug
---

## 1. 標題與摘要
- **來源**：`E2E (Playwright)` / `PBT (Hypothesis / Schemathesis)` / `Bombadil` / `Manual`
- **AI 建議判定**（若由 Agent 回報）：`行為不符（產品 Bug）` / `疑似` / `改版`

## 2. 重現步驟（可複製執行的最小步驟）
1.
2.
3.

**一行重現指令（若有）**：
```bash
# 例：pnpm --dir e2e exec playwright test tests/shopper/xxx.spec.ts
```

## 3. 預期結果 vs 實際結果（Diff）
| 項目 | 預期結果 (Expected) | 實際結果 (Actual) |
|---|---|---|
| **UI / 狀態** | | |
| **API / DB** | | |

## 4. 環境資訊
- **Commit SHA / Branch**：
- **目標環境**：`local` / `staging` / `production`
- **角色 / 帳號類型**：`guest` / `shopper` / `admin`
- **OS / Browser**：

## 5. 截圖 / 錄影 / Trace 證據
- **截圖 / 錄影**：
- **Trace / Console / Network 關鍵錯誤**：

## 6. Human 把關決策
- [ ] **修產品 Bug**（交由開發修復並補回歸測試）
- [ ] **UI 改版**（授權更新 locator / test-plan）
- [ ] **誤報 / 環境問題**（關閉並記錄原因）
