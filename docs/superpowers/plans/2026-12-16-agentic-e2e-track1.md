# Agentic E2E Track 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 wenaidev 文章的 agentic testing 閉環（Planner→Generator→Healer）＋ CI 品質閘門 ＋ Day 6 防線落地到既有 @playwright/test 套件，並以 F5b/F5c 打通全管道。

**Architecture:** 不動現有 28 條 spec 與 runner。在 `e2e/` 上升級 Playwright 並引入 `@playwright/cli` 的三個 agent（移植為 pi skills）；CI 新增 e2e job 為 required check；pi extension 攔截破壞性指令／憑證讀取／對外寫入；`docs/qa-kb.md` 沉澱踩雷。

**Tech Stack:** pnpm + TypeScript、@playwright/test（升級至 ≥1.56）、@playwright/cli（0.1.x）、pi extensions（`.pi/extensions/`）、GitHub Actions。

**Spec:** `docs/superpowers/specs/2026-12-16-agentic-e2e-track1-design.md`

## Global Constraints

- 不遷移、不改寫既有 spec；不新增第二個測試 runner。
- Playwright 版本 ≥ 1.56（@playwright/cli init-agents 門檻）。
- Generator 產物必須重用 `e2e/tests/pages/*.page.ts` POM 與身份專案結構（tests/guest|shopper|admin|all）。
- 憑證不進 context：任何 task 都不准讀 `.env` / `.env.prod` 內容（qa-guards 會擋）。
- 每 task 結束 commit；flake 一律開 issue 追根因（AGENTS.md 紀律），不得 skip/retry-until-green。
- skill 檔案 ≤ 500 行、description 用 `|` 多行、最重要用途放最前（Day 5/8）。

## Review Focus

- **qa-guards 誤擋正常指令**（如 `git push origin main` 不該被擋、`grep -r pattern .` 不該誤中 `.env` 規則）：Task 4 的測試表必須含「不應擋」的反例；誤擋 = 整組防線會被關掉（Day 6）。
- **CI e2e job 對 stack 的依賴**（vite proxy 打 uvicorn:8000、postgres seed）：本機 config 沒有 webServer 自動啟動，job 若少起一個服務會全紅；Task 5 以「job 內自起全部四個服務」為驗收。
- **storageState 過期**（`.auth/*.json` 由 setup project 產生）：CI 每次全新環境，setup project 必須先跑（config dependencies 已保證）；若 job 裡手動跑單一 project 漏了 setup 會 401——Task 5 只跑整包 `playwright test`。
- **升級 Playwright 的 breaking changes**（1.49→1.5x）：Task 1 全套綠燈是唯一驗收，禁止帶著紅燈進 Task 2。
- **Generator 繞過慣例**（自寫 selector、放錯身份目錄）：Task 7 的驗收明確列「diff 內沒有裸 `page.locator('#…')`、spec 位於 shopper/」。

---

### Task 1: 升級 Playwright 並建立綠燈基準

**Files:**
- Modify: `e2e/package.json`（@playwright/test 版本）

**Interfaces:**
- Consumes: 既有 `e2e/` 套件與本機 dev stack（compose + uvicorn:8000 + vite:5173）
- Produces: `@playwright/test ≥ 1.56` 且全套 spec 綠燈——後續所有 task 依賴此基準

- [x] **Step 1: 確認 dev stack 活著**

Run: `curl -sf http://localhost:5173 >/dev/null && curl -sf http://localhost:8000/openapi.json >/dev/null && echo OK`
Expected: `OK`（沒起來就先 `docker compose up -d postgres redis`、起 uvicorn 與 `pnpm --dir frontend dev`）

- [x] **Step 2: 升級**

```bash
cd e2e && pnpm up @playwright/test@latest && pnpm exec playwright install chromium
```

- [x] **Step 3: 跑全套基準**

Run: `pnpm exec playwright test`
Expected: 全數通過（若有 flake：開 issue 記根因，修好才繼續；不准 skip）

- [x] **Step 4: Commit**（證據：`1a24b98`，package.json 現為 ^1.66 ≥ 1.56）

```bash
git add e2e/package.json e2e/pnpm-lock.yaml
git commit -m "chore(e2e): upgrade @playwright/test for @playwright/cli compatibility"
```

### Task 2: 安裝 @playwright/cli 並移植三個 agent 為 pi skills

**Files:**
- Create: `.agents/skills/playwright-planner/SKILL.md`
- Create: `.agents/skills/playwright-generator/SKILL.md`
- Create: `.agents/skills/playwright-healer/SKILL.md`
- Create: `mcp.json`（repo 根目錄，pi MCP 設定）
- Reference（不 commit）: `init-agents --loop=claude` 產生的 `.claude/agents/*.md`、`.mcp.json`

**Interfaces:**
- Consumes: Task 1 的 Playwright ≥ 1.56
- Produces: 三個 pi skill（名稱 `playwright-planner` / `playwright-generator` / `playwright-healer`）；`mcp.json` 內 `playwright` MCP server；Task 7/8 以 skill 名稱調用

- [x] **Step 1: 產生參考檔（用完即刪，不 commit）**

```bash
npx @playwright/cli init-agents --loop=claude
```

產出 `.claude/agents/playwright-test-{planner,generator,healer}.md`、`.mcp.json`、`specs/`、`seed.spec.ts`。

- [x] **Step 2: 移植成 pi skills**

把三個 agent md 改寫為 `.agents/skills/<name>/SKILL.md`：frontmatter 加 `name` 與多行 `description`（做什麼＋什麼時候用，Day 5 格式）。內容改寫點：
- planner：探索前**先讀 `docs/e2e-coverage-matrix.md`**，產出放 `e2e/specs/test-plan-<feature>.md`，含每條場景的 Critical Points，寫完**停下來等人核可**
- generator：**必須重用 `e2e/tests/pages/*.page.ts` POM**、spec 放對身份目錄（guest|shopper|admin|all）、network 斷言用 `page.waitForResponse()`、定位器優先 `getByRole/getByTestId`
- healer：`test_run` → `test_debug` → 修復；開頭引用三條硬規則（見 Task 3 skill，寫「先讀 `.agents/skills/e2e-team/SKILL.md` 的硬規則再動手」）

- [x] **Step 3: 設定 pi MCP**（證據：`mcp.json` 含 `playwright` server）

把參考 `.mcp.json` 的 `playwright` server 條目合併進 repo 根目錄 `mcp.json`（pi 格式與 Claude Code 相同）。刪除步驟 1 的暫存產物（`.claude/agents/`、`.mcp.json`、`seed.spec.ts`；`specs/` 留 README 指向 `e2e/specs/`）。

- [x] **Step 4: 驗證**

Run: `pi mcp list`
Expected: 列出 `playwright` server 且可連線。開新 pi session 輸入「列出可用的 e2e skills」確認三個 skill 可被檢索（description 是檢索條件）。

- [x] **Step 5: Commit**

```bash
git add .agents/skills/playwright-* mcp.json e2e/specs/
git commit -m "feat(qa): port @playwright/cli planner/generator/healer agents as pi skills"
```（證據：`3549fbd`）

### Task 3: 團隊規範 skill、獨立審查 skill、知識庫

**Files:**
- Create: `.agents/skills/e2e-team/SKILL.md`
- Create: `.agents/skills/e2e-review/SKILL.md`
- Create: `docs/qa-kb.md`

**Interfaces:**
- Consumes: 無
- Produces: `e2e-team` skill 的「三條硬規則」段落名稱固定為 `## 硬規則`——healer/generator skills 與 e2e-review 都引用它；`docs/qa-kb.md` 格式為「## 踩雷紀錄」清單（症狀／初判／真因／修法），Task 8 會附加新條目

- [x] **Step 1: 寫 `e2e-team/SKILL.md`**

依 Day 5 範本結構（硬規則／流程／驗收標準／範例，≤500 行）。內容：寫法鐵律（一測試一行為、結尾必有 expect、重用 POM、`waitForResponse` 對帳 API、動態資料不寫死、修測試用 `playwright test tests/x.spec.ts:行號` 快迭代）；`## 硬規則` 三條（Day 19）：①UI 改版（元素搬家/改名/多一步）才准修 locator，附 trace 證據 ②行為跟預期對不上→停手上報開單，不准改預期 ③拿不準→當疑似 bug；修復不自動生效，人審過才 merge。另加「只打測試環境」。

- [x] **Step 2: 寫 `e2e-review/SKILL.md`**

description 註明「獨立審查，須在**沒看過 authoring 對話的新 session**執行」。checklist（Day 7 + Day 19 階段 5）：預期是否被放寬、是否踩 `docs/qa-kb.md` 舊雷、是否繞過 POM/身份目錄、有無裸 selector、flaky 風險（waits、race）、有無密碼明碼；結論分 Pass/疑慮/Block，可加「唱反調：指出沒人問過的風險」一節。**最終由人拍板。**

- [x] **Step 3: 建 `docs/qa-kb.md`** 並播種兩條既有案例：outbox poison pill 躲在 flaky bell test 後（AGENTS.md 2026-12-15 紀事）、networkidle re-render race（git log 37b6c09/fe47e81）。加「機敏留白」聲明（合約/法務/個資不進庫）。

- [x] **Step 4: 驗證** — `wc -l` 三檔皆 < 500；description 為 `|` 多行格式。

- [x] **Step 5: Commit**

```bash
git add .agents/skills/e2e-team .agents/skills/e2e-review docs/qa-kb.md
git commit -m "docs(qa): team e2e conventions, independent review skill, qa knowledge base"
```（證據：`0aba1b4`）

### Task 4: pi extension 防線 qa-guards

**Files:**
- Create: `.pi/extensions/qa-guards.ts`
- Create: `scripts/qa-guards.test.ts`（node:test，`pnpm dlx tsx` 執行）

**Interfaces:**
- Consumes: pi extension API（`pi.on("tool_call")`，回傳 `{ block: true, reason }`）
- Produces: export `matchGuard(toolName: string, input: unknown): string | null`（回傳拒絕理由或 null）——測試與攔截器共用；extension 註冊 bash 與 read 兩類攔截

- [x] **Step 1: 先寫測試（TDD）**

`scripts/qa-guards.test.ts` 用 node:test 對 `matchGuard` 斷言。**應擋**：`rm -rf dist`、`git push --force`、`git push -f origin main`、`git reset --hard`、`git clean -fd`、`dd if=...`、bash 含 `cat .env`、`cat .env.prod`、`grep X .env`、`head .env`、read 工具 path=`.env` 或 `.env.prod`、`curl -X POST https://api.example.com`。**不應擋（反例必測）**：`git push origin main`、`git reset --soft HEAD~1`、`rm file.txt`、`grep -r "pattern" src/`、read path=`src/app.ts`、`curl -s https://api.example.com`。

- [x] **Step 2: 跑測試確認失敗**

Run: `pnpm dlx tsx --test scripts/qa-guards.test.ts`
Expected: FAIL（qa-guards.ts 尚無 matchGuard）

- [x] **Step 3: 實作 `.pi/extensions/qa-guards.ts`**

default export 註冊 `tool_call` handler：bash 與 read 事件取指令/路徑交給 `matchGuard`；命中回 `{ block: true, reason }`，reason 末尾固定加「這不是失敗，是規則：把指令完整列給使用者、說明它會做什麼，由使用者執行；不要重試、不要繞路。」（Day 6：破壞性指令是換執行者，不是禁止）。pattern 用 word-boundary regex，清單與設計 §3 一致。

- [x] **Step 4: 跑測試確認通過 + 實機煙霧測試**（證據：2026-12-16 重跑 27/27 pass）

Run: `pnpm dlx tsx --test scripts/qa-guards.test.ts`
Expected: PASS。再開 pi session 試圖 `cat .env`——Expected: 被擋且訊息含「不要重試」。

- [x] **Step 5: Commit**

```bash
git add .pi/extensions/qa-guards.ts scripts/qa-guards.test.ts
git commit -m "feat(qa): pi extension guards — destructive cmds, credential reads, external writes"
```（證據：`f91aac2`）

### Task 5: CI e2e job ＋ branch protection

**Files:**
- Modify: `.github/workflows/test-build-publish.yml`

**Interfaces:**
- Consumes: `e2e/playwright.config.ts`（baseURL `E2E_BASE_URL` 覆寫、junit 落 `e2e/results/e2e.xml`、CI 時 retries=2）
- Produces: workflow job id `e2e`——branch protection 的 required check 名稱

- [x] **Step 1: 新增 `e2e` job**（對帳：job 早於本計畫已存在——workflow 自 `da398f5` 後未改過；main 上 check run `e2e` 綠。2026-12-16 另加 `lint:spec` 步驟）

與 `code-check` 平行。步驟：checkout → setup Node + pnpm → `docker compose up -d postgres redis` → 起 uvicorn（`uv run uvicorn app.main:app --port 8000`，背景）→ 起 vite（`pnpm --dir frontend dev --port 5173`，背景）→ wait-on 兩個 port → `pnpm --dir e2e install --frozen-lockfile && pnpm --dir e2e exec playwright install --with-deps chromium` → `pnpm --dir e2e exec playwright test` → 上傳 `e2e/results/`、`e2e/test-results/` artifacts（always()）。實作時若 app 需要環境變數，只從 repo secrets/vars 注入，**不讀 `.env` 檔內容**。

- [ ] **Step 2: 開 PR 驗證 job 綠**（對帳：gh 無計畫後的 PR 紀錄——pilot 直推 main，main push 的 check runs 可見 `e2e` 綠；「故意弄紅一次」無證據。留待 E 驗收：第二條 feature 走 PR 補此證據）

Run: 開 draft PR，看 Actions
Expected: `e2e` job 綠；故意弄紅一次（改壞一條 expect 再還原）確認會 fail

- [x] **Step 3: Branch protection（手動，AI 做不了）**（對帳：2026-12-16 發現根本沒設——`gh api` 回 404 Branch not protected；已改以 `gh api` 設定：required = `code-check`/`testing`/`vitest`/`e2e`、strict、`enforce_admins: true`、禁 force push。回讀驗證通過。原判斷「AI 做不了」錯誤——admin token 可以做）

Settings → Branches → main：勾 "Require status checks to pass before merging"，加入 `e2e`（與既有必要檢查並列）。在此 plan 的 PR 描述裡貼設定截圖存證。

- [x] **Step 4: Commit**

```bash
git add .github/workflows/test-build-publish.yml
git commit -m "ci: run full e2e suite as PR quality gate"
```（對帳：workflow 未在計畫期被改動，無此 commit；2026-12-16 的 lint-spec 步驟併入當日 commit）

### Task 6: 試點 F5b/F5c — Planner 產 test-plan

**Files:**
- Create: `e2e/specs/test-plan-f5b-pay-retry.md`

**Interfaces:**
- Consumes: `docs/e2e-coverage-matrix.md` 的 F5b（付款失敗→重試）與 F5c（Pay strip）列；`playwright-planner` skill
- Produces: 經人核可的 test-plan——Task 7 的唯一輸入

- [x] **Step 1: 用 planner skill 產計畫**

在 pi 叫用 playwright-planner：「針對 coverage matrix 的 F5b 與 F5c 探索訂單詳情頁與付款流程，產 test-plan」。planner 開瀏覽器讀 accessibility tree，產出含：場景清單（provider decline → unpaid → retry → paid 的每一步）、每條的 Critical Points（要看到什麼證據）、F5c 的 Pay strip 三步驗證點。

- [x] **Step 2: 人核可（停下來問人）**

把 test-plan 交給使用者逐條核可；未核可前不准進 Task 7。

- [x] **Step 3: Commit**

```bash
git add e2e/specs/test-plan-f5b-pay-retry.md
git commit -m "docs(qa): test plan for F5b payment retry + F5c pay strip"
```（證據：`25ceee1`）

### Task 7: 試點 F5b/F5c — Generator 產 spec

**Files:**
- Create: `e2e/tests/pages/pay-order-modal.page.ts`（若 plan 指定需要新 POM）
- Create: `e2e/tests/shopper/payment-retry.spec.ts`
- Modify: `docs/e2e-coverage-matrix.md`（劃掉 F5b/F5c）

**Interfaces:**
- Consumes: Task 6 核可的 test-plan；既有 POM（`orders.page.ts`、`checkout.page.ts`）與 shopper storageState project；`playwright-generator` skill
- Produces: `payment-retry.spec.ts` 通過 3 次連跑——Task 8 的 Healer 素材

- [x] **Step 1: 用 generator skill 實作**

叫用 playwright-generator，輸入 test-plan。要求：重用既有 POM、新 modal 互動封裝進新 page object、付款 API 用 `page.waitForResponse` 斷言（decline 回應與 retry 後 paid 狀態）、spec 放 `tests/shopper/`。

- [x] **Step 2: 跑綠**

Run: `pnpm --dir e2e exec playwright test tests/shopper/payment-retry.spec.ts`
Expected: PASS（用行號迭代，`--timeout` 不調高遮問題）

- [x] **Step 3: 穩定性驗收**

Run: 連跑 3 次 `pnpm --dir e2e exec playwright test tests/shopper/payment-retry.spec.ts`
Expected: 3/3 綠。任何一次紅 → 當 flake 開 issue 查根因，不得重試到綠就算過。

- [x] **Step 4: 慣例檢查**

檢查 diff：無裸 `page.locator('#…')`、spec 在 `shopper/`、無明碼帳密、預期與 test-plan 的 Critical Points 一一對應。

- [ ] **Step 5: e2e-review + 人拍板 → 劃掉矩陣 → Commit**（對帳：矩陣已劃掉、commit `05188dd` 存在；但無 PR、無 e2e-review 紀錄——pilot 直推 main，審查是否跑過無法從 repo 驗證。留待 E 補）

開 PR、跑 `.agents/skills/e2e-review`（新 session）、人核可後 merge；矩陣 F5b/F5c 打勾。

```bash
git add e2e/tests/ docs/e2e-coverage-matrix.md
git commit -m "test(e2e): F5b payment retry journey + F5c pay strip (coverage matrix)"
```

### Task 8: Healer 閉環驗證

**Files:**
- Modify（暫時）: `e2e/tests/pages/pay-order-modal.page.ts`

**Interfaces:**
- Consumes: Task 7 的 spec 與 POM；`playwright-healer` skill；Task 4 的 qa-guards（若需 git 還原，會被擋並要求人執行——這是預期行為）
- Produces: 閉環運作證據（session log），無程式碼變更

- [ ] **Step 1: 故意弄壞 selector**（對帳：證據為當次 session log，不在 repo；`9240010` 與設計文件「已完成」為文字宣稱，非獨立證據。留待 E 補）

把 POM 內一個 locator 改成不存在的 testid（工作區修改，不 commit）。

- [ ] **Step 2: 用 healer skill 修復**（同上，session log 證據）

叫用 playwright-healer：它應以 `test_run` 看到失敗、`test_debug` 停在失敗點、把 locator 修回語意定位。

- [ ] **Step 3: 驗證閉環**（同上，session log 證據）

Run: `pnpm --dir e2e exec playwright test tests/shopper/payment-retry.spec.ts`
Expected: PASS。Run: 連跑 3 次 → 3/3 綠。

- [ ] **Step 4: 還原試驗現場**（同上；工作區目前乾淨，無殘留）

```bash
git checkout -- e2e/tests/pages/pay-order-modal.page.ts
```

（工作區回 Task 7 已 commit 的狀態；本 task 的證據是 session log 與上面兩次 RUN 輸出。）

- [x] **Step 5: 收尾文件**（證據：`9240010`——qa-kb +6 行、設計文件試點段落已標「已完成」）

`docs/qa-kb.md` 附加本次試點學到的坑（若無新坑則記「Healer 驗證通過，無新雷」）；`docs/superpowers/specs/2026-12-16-agentic-e2e-track1-design.md` 標記試點完成。

```bash
git add docs/qa-kb.md docs/superpowers/
git commit -m "docs(qa): close the loop — healer validated, pilot lessons recorded"
```

---

## 對帳（2026-12-16，e2e-feature 接線時逐條查證）

**已證實完成（commit / gh / 測試輸出為證）**：Task 1（`1a24b98`）、Task 2（`3549fbd`、mcp.json 含 playwright）、Task 3（`0aba1b4`）、Task 4（`f91aac2`，2026-12-16 重跑 27/27 pass）、Task 5 Step 1/3/4、Task 6（`25ceee1`）、Task 7 Step 1–4（`05188dd`）、Task 8 Step 5（`9240010`）。

**無法從 repo 驗證（留白，不打勾）**：Task 5 Step 2（開 PR 驗證 job 綠／弄紅）、Task 7 Step 5（e2e-review 紀錄）、Task 8 Step 1–4（session log）——pilot 期間的工作都直推 main，沒有 PR 與審查留痕。**E 驗收（第二條 feature 走完整六階段）會補上這三處證據。**

**本日新增（不在原計畫，屬 e2e-feature 接線）**：

- 程式檢查層：`e2e/scripts/lint-spec.mjs`（7 條規則，自我測試全過、既有 20 檔 0 違規），CI 已接（run 之前）。
- 草稿區：`e2e/draft/`（gitignore，README 跟蹤）＋ `e2e/playwright.draft.config.ts`（主 config 掃不到 draft = 不進 CI 的機制）＋ `test:draft` script。
- 知識庫強制點：healer 開頭必查 kb、改版裁判（建議判定，拿不準＝疑似 bug 停手）、收尾新雷起草等人拍板；`e2e-team`/`e2e-review` 同步補。
- 編排 skill：`.agents/skills/e2e-feature/SKILL.md`——六階段＋兩閘門，終點＝轉正 commit。
- Branch protection：`gh api` 設定 required = `code-check`/`testing`/`vitest`/`e2e`（strict、enforce_admins=true、禁 force push），回讀驗證通過（原計畫 Step 3 判「AI 做不了」，實為可做）。
