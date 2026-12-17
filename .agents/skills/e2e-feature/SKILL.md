---
name: e2e-feature
description: |
  六階段 E2E 開發閉環編排：丟一句「有這個新功能」，從立項→探索產 test-plan→產 spec→修復→知識庫→轉交獨立審查→轉正，产出 test case 與可 commit 的程式碼。
  Use when 使用者宣告一個新功能/改動需要 E2E 覆蓋（例如「用 e2e-feature，新功能是 F5d 雙分頁競爭」），要 agent 自己走完整條流程直到 spec 產出。
---

# E2E Feature 開發閉環（編排 skill）

把 `docs/e2e-coverage-matrix.md` 的一條未測 feature，走完六階段，產出**通過全部關卡的 test case 與 spec**。
本 skill 是流程本體：它按序呼叫既有 skill，並在兩個閘門停下來等人。

## 硬規則（全程適用，不可跳過）

1. **L1 / L2 風險分流（與兩個閘門）**：
   - **L1 Fast-track**（單純 UI 顯示、靜態查詢、無狀態切換、低風險補測）：免閘門 1、免獨立 `e2e-review`，靠 `pnpm --dir e2e check:spec` 0 違規＋正式區 `3/3` 綠把關，完成後可直接轉正。
   - **L2 Full-track**（金流、權限、併發、狀態機、或影響範圍不確定者）：`test-plan` 未經人核可，不准產 spec；`e2e-review` 未 Pass ＋人拍板，不准轉正。
2. **轉正前產物只進 `e2e/draft/`**（gitignore）；`tests/` 永遠只存在通過全部關卡的 spec。
3. **轉正四條件缺一不可**：連跑 3/3 綠 ＋ `lint:spec` 0 違規 ＋ review Pass ＋ **全套綠**（`pnpm --dir e2e test`，含 setup）。全套只在轉正前跑——草稿期迭代照樣只跑草稿 3/3，不為此付全套成本；全套是為了在轉正前抓到「改共用 POM 連累其他 spec」（POM 進版控不能 drop，只有全套抓得到）。
4. **知識庫必查必寫**：動手前查 `docs/qa-kb.md` 舊雷；新雷起條目**人拍板後才入庫**。
5. 沿用 `.agents/skills/e2e-team/SKILL.md` 的 `## 硬規則` 三條（改版才修 locator／行為對不上停手上報／拿不準當疑似 bug）與寫法鐵律。
6. 憑證不進 context：全程禁讀 `.env` / `.env.prod`（qa-guards 會擋）。
7. **責任終點 = 轉正 commit**。不開 PR、不 merge、不劃矩陣——那是人拍板後的事。

## Workflow

### 階段 1：立項（矩陣是唯一入口）

1. 讀 `.agents/skills/e2e-team/SKILL.md`（硬規則＋寫法鐵律）與 `docs/qa-kb.md`（踩雷紀錄）。
2. 讀 `docs/e2e-coverage-matrix.md`，找到目標 feature：
   - 已是 `✓` → 停，回報「已覆蓋」，問使用者是否為新改動需要重測；
   - 矩陣沒有這一列 → 補一列（e2e 欄打 `✗`），若為 L2 併入閘門 1 一起核可；
   - `✗` → 判定風險等級：**L1（Fast-track）** 或 **L2（Full-track）**。

### 階段 2：計畫＋探索

1. 呼叫 `playwright-planner` skill（以**資深 QA 架構師**角色）：探索頁面、產出 Verification Matrix（含 Clarify 反問與分層派工）及詳細場景，寫入
   `e2e/specs/test-plan-<feature>.md`（場景＋每條的 Critical Points）。
2. **L1**：直接進階段 3。
   **L2**：⛔ **閘門 1**：停下，把 test-plan（與新補的矩陣列）交給使用者核可。
   **未核可不准進階段 3。**

### 階段 3：產腳本（草稿區）

1. 核可後呼叫 `playwright-generator` skill，輸入 test-plan。
2. **產物只寫進 `e2e/draft/`**：spec 與 POM 草稿都放這裡（此階段覆寫 generator 內
   「直接寫 tests/」的預設——那是轉正後的位置）。

### 階段 4：草稿驗證＋自我修復

1. 跑草稿：`pnpm --dir e2e exec playwright test --config=playwright.draft.config.ts draft/<file>`
   （或 `pnpm --dir e2e test:draft draft/<file>`；需要 storageState 先跑主 suite `--project=setup`）。
2. 失敗 → 呼叫 `playwright-healer`（先查 kb 舊雷、給改版裁判建議判定、受三硬規則約束）。
   **修復上限 3 輪**：同一失敗修 3 輪仍紅 → 停手上報（開 issue），交回人，不准繼續試。
3. **退出條件**：草稿連跑 3 次 3/3 綠 ＋ `pnpm --dir e2e lint:spec` 0 違規。
   任何一次紅 = 當 flake 開 issue 追根因，禁 skip／retry-until-green。

### 階段 5：知識庫

1. 確認診斷過程已查 `docs/qa-kb.md`（沒查先補查）。
2. 有新雷（症狀與真因不一致）→ 起草 qa-kb 條目（症狀／初判／真因／修法）→
   ⛔ 停下給人看，**拍板後才寫入** `docs/qa-kb.md`。
3. 無新雷 → 不改 kb 檔案。
4. 無論有無新雷，把查/寫結果記在 test-plan 末尾新增的 `## kb 查閱紀錄` 一節。

### ⛔ 閘門 2：獨立審查（L2 必經，L1 跳過）

**L1**：跳過此閘門，直接進階段 6。
**L2**：使用獨立乾淨 context（新 session 或隔離 `subagent`，以**獨立 E2E Reviewer** 角色、不帶 authoring 對話歷史）執行 `e2e-review`。
為兼顧零信任品質與速度，審查員**只須親自讀取** `e2e-review/SKILL.md`、`docs/qa-kb.md`、`e2e/specs/test-plan-*.md`、`e2e/draft/` spec（或 diff），並親手執行 `pnpm --dir e2e check:spec`（不翻無關檔案、不重跑 Playwright）。

收到 Pass ＋ 唱反調報告後呈現給人拍板。
**review Pass ＋ 人拍板前，不准進階段 6。**

### 階段 6：轉正（收到 Pass ＋拍板後才執行）

1. 搬檔：draft spec → `e2e/tests/<guest|shopper|admin|all>/`，POM → `e2e/tests/pages/`；刪掉 draft 副本。
2. 搬移後在正式區重跑：`pnpm --dir e2e exec playwright test tests/<role>/<file>`，連跑 3 次 3/3 綠。
3. **全套綠**：`pnpm --dir e2e test`（四條件之一——尤其本次轉正有動過 `tests/pages/` 時，這是抓「改共用 POM 連累其他 spec」的唯一關卡）。
4. `pnpm --dir e2e lint:spec` 再確認 0 違規。
5. Commit（spec＋POM＋test-plan＋qa-kb 若有更新），訊息例：
   `test(e2e): <feature> journey (coverage matrix)`。
6. 回報後續（人的動作）：push／開 PR → CI `e2e` job 綠 → merge → 矩陣打勾劃掉。

## 驗收標準

- [ ] `e2e/specs/test-plan-<feature>.md` 存在且經閘門 1 核可
- [ ] spec 在正確身份目錄、重用 POM、正式區 3/3 綠（搬移後重跑的紀錄）
- [ ] 全套 `pnpm --dir e2e test` 綠（轉正四條件之一）
- [ ] `pnpm --dir e2e lint:spec` 0 違規
- [ ] test-plan 有 `## kb 查閱紀錄`；新雷（若有）已入庫且經人拍板
- [ ] `e2e-review` Pass（新 session）＋人拍板紀錄
- [ ] 轉正 commit 存在；未開 PR、未 merge、未劃矩陣

## 範例

> 「用 e2e-feature，新功能是 F5d 雙分頁競爭（矩陣第 18 列）」

→ 立項 → planner → ⛔「test-plan 在這，請核可」→ generator（draft）→ 3/3＋lint → kb →
⛔「請開新 session 跑 e2e-review」→ 收到 Pass → 轉正 commit → 回報「剩 PR/CI/merge/劃矩陣由你拍板」。
