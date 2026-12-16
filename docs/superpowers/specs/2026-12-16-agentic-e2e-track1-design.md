# 軌道一導入設計：Agentic E2E 閉環落地在既有 @playwright/test 套件上

日期：2026-12-16
狀態：已核准（選項 1：@playwright/cli 閉環長在現有套件；harness = pi）
來源：iThome 鐵人賽「測試的前提正在改變」Day 5–30 ＋ wenaidev《Agentic Testing 閉環》《CI/CD 品質防線》

## 意圖與背景

把文章的框架與架構落地到 backend-lab。盤點後的事實：

- 已有 28+ 條 spec 的 `@playwright/test` 套件（`e2e/`）：POM、setup/guest/shopper/admin 身份專案 + storageState、junit、trace/截圖 on failure——這就是 Day 18 說的「每天跑純程式」那層。
- **CI 沒有 e2e**（`e2e/playwright.config.ts` 註解自認的 TODO）：測試存在但不擋 PR。
- `docs/e2e-coverage-matrix.md` 已是驗證矩陣，並標好下一條：F5b 付款失敗→重試、F5c Pay strip。
- repo 根目錄有 `.env` / `.env.prod` → Day 6 憑證防線是真需求。
- harness = pi：hook 防線用 pi extension（`pi.on("tool_call")` 攔截），MCP 用專案 `mcp.json`（Claude Code 同格式）。

## 目標

1. CI 紅綠燈：PR 跑全套 e2e，required check 擋 merge（wenaidev 品質防線落地）。
2. Authoring 閉環：Planner（讀矩陣 → test-plan → 人核可）→ Generator（照 POM 慣例產 spec）→ Healer（失效修復），全部用 `@playwright/cli` + pi skills。
3. 防線：pi extension 三條（破壞性指令、憑證不進 context、對外寫入封裝）。
4. 試點 feature：F5b + F5c 打通「矩陣 → test-plan → spec → CI 綠燈 → 矩陣劃掉」全管道。
5. 作業系統：團隊 skill（寫法鐵律 + 三條硬規則）、獨立 AI 審查 skill、`docs/qa-kb.md` 知識庫。

## 非目標

- **不遷移**現有 28 條 spec 到任何新框架；不引入第二個測試 runner。
- e2e.com（e2e-inc/e2e）框架 → v2 試點：挑一條「寫死腳本會很痛」的模糊流程用 `agent.act` + replay cache + `--strict-cache`，驗證價值後再議。v1 不裝。
- LangSmith / AI Agent 產品測試（系列軌道二）。
- 多瀏覽器矩陣、Locust 壓測、decisionFilter。

## 反目標（出現即失敗）

- 假綠燈：放寬預期遷就壞行為、retry-until-green 而不查根因（AGENTS.md 紀律）。
- 誤擋過多的 hook 被整組關掉（Day 6：會誤擋的規則比沒規則更糟）。
- Generator 繞過 POM／身份專案慣例自幹 selector。
- 憑證進 context（`.env`、`.env.prod` 被讀入對話）。

## 制約

- Playwright ≥ 1.56（`@playwright/cli` init-agents 的門檻）；現為 ^1.49，需先升級並跑綠基準。
- e2e 針對「已跑著的開發 stack」：compose postgres/redis + uvicorn:8000 + vite:5173；CI job 需自起 stack（config 註解已指明做法）。
- CI 現有 `retries: CI ? 2 : 0`——保留現狀，但 flake 必須開單追根因（AGENTS.md 紀律）。
- harness = pi：skills 放 `.agents/skills/`，extension 放 `.pi/extensions/`，MCP 放專案 `mcp.json`。

## 方案取捨（Approaches）

| 方案 | 內容 | 結果 |
| --- | --- | --- |
| 1. `@playwright/cli` 閉環長在現有套件 | Planner/Generator/Healer + CI 閘門 + 防線 + KB | ✅ **採用**：逐字還原 wenaidev 文章設計；不動現有套件；雙 runner 成本為零 |
| 2. e2e.com 框架為新測試主體 | 新測試走 e2e runner，agent.act + cache | 不採（v1）：雙 runner、雙 auth 模型、雙 reporter 長期維護成本；留 v2 試點 |
| 3. 純手刻 Day 18–19 架構 | 自建探索/修復/知識庫框架 | 不採：e2e.com 與 playwright-cli 已是成品，重造無益 |

## 設計

### 1. 結構

```
repo/
├─ mcp.json                          # pi MCP：playwright server（自 .mcp.json 移植）
├─ .pi/extensions/qa-guards.ts       # Day 6 三防線（tool_call 攔截）
├─ .agents/skills/
│  ├─ playwright-planner/            # 自 init-agents 參考檔移植：讀矩陣 → test-plan
│  ├─ playwright-generator/          # 移植＋改寫：必須沿用 POM 與身份專案慣例
│  ├─ playwright-healer/             # 移植：test_run / test_debug 修復
│  ├─ e2e-team/                      # 團隊寫法鐵律 + 三條硬規則（Day 18–19）
│  └─ e2e-review/                    # 獨立 AI 審查（Day 7 + Day 19 階段 5）
├─ e2e/
│  ├─ specs/                         # test-plan 存放（人核可閘門的載體）
│  └─ tests/pages/…                  # 既有 POM，Generator 必須重用
├─ docs/
│  ├─ qa-kb.md                       # 知識庫：排查路徑、踩雷（機敏留白，Day 8/9）
│  └─ e2e-coverage-matrix.md         # 既有矩陣＝驗證矩陣，補一格劃一格
└─ .github/workflows/test-build-publish.yml   # 新增 e2e job
```

### 2. 閉環流程

```
docs/e2e-coverage-matrix.md（驗證矩陣）
  → playwright-planner：探索頁面 → e2e/specs/test-plan-<feature>.md（含 Critical Points）
  → 人核可（停下來問人，Day 18 階段 1）
  → playwright-generator：照 POM + 身份專案產 spec；network 斷言用 page.waitForResponse
  → 本機跑綠 + 重複跑 3 次確認穩定（flaky 比失敗更糟）
  → e2e-review（獨立乾淨 session）→ 人拍板 → PR
CI：e2e job 紅 → 擋 merge；UI 改版 PR 由作者修 locator（Day 19：改版才修）
Healer：test_run → test_debug → 修復；三條硬規則：改版才修／行為變了停手上報／拿不準當 bug
```

### 3. 防線（pi extension，Day 6 範本改 pi 形）

| 線 | 規則 | 行為 |
| --- | --- | --- |
| 破壞性指令 | `rm -rf`、`git push -f/--force`、`git reset --hard`、`git clean -fd`、`dd` | deny + 「列給使用者執行，不要重試」 |
| 憑證 | 讀 `.env`、`.env.prod`（read 工具與 bash cat/grep/head/tail/less） | deny + 指向「只回報有無」的替代做法 |
| 對外寫入 | `curl -X POST/PUT/DELETE/PATCH`、未封裝的外部 API 寫入 | deny + 「先封裝或問人」 |

定位誠實標示：擋日常誤用，不擋惡意繞過；誤擋就修清單，不整組關掉。

### 4. CI（GitHub Actions）

在 `test-build-publish.yml` 新增 `e2e` job：起 compose postgres/redis → 起 uvicorn → 起 vite:5173 → `pnpm install && playwright install chromium` → `pnpm exec playwright test` → 上傳 junit + trace artifacts。Branch protection 設 required check（手動設定步驟）。

### 5. 獨立審查層

`.agents/skills/e2e-review/SKILL.md`：沒看過 authoring 對話的新 session，只給「這次改動 + 規範」；查：預期是否被放寬、是否踩 `docs/qa-kb.md` 舊雷、是否繞過 POM、flaky 風險；可唱反調。人拍板。

## 試點

F5b（付款失敗 → 重試）＋ F5c（訂單詳情 Pay strip）——矩陣自己標的「下一條」。已完成並於矩陣劃掉（`payment-retry.spec.ts` 3/3 綠燈），管道打通。

## v2 候選

- e2e.com 框架試點（agent.act + cache + strict-cache）。
- `@playwright/cli` 版本升級跟隨策略（目前 0.1.x）。
- Locust 壓測、post-deploy 巡檢排程（矩陣非功能層）。

## 保留給實作者

- authoring 用哪個 model（pi 現行設定即可；Day 17：不用免費/小模型）。
- CI job 內 stack 啟動的細節（compose vs services）——以 config 註解指示為準。
