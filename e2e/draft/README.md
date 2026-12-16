# Draft 區（草稿區）

> 文章 Day 18：探索期／試錯期產生的測試腳本**只准放這裡**，驗收全過才「轉正」進 `tests/`。
> 本目錄內容**不進版控**（見根 `.gitignore`）——正式區永遠只存在通過全部關卡的 spec。

## 什麼時候用

`e2e-feature` 流程的階段 3-4：generator 產的 spec、POM 草稿、探索性試寫腳本，全部先落在這裡。

## 怎麼跑

草稿在 `testDir: './tests'` 之外，主 config 掃不到（這就是「不進正式 suite、不進 CI」的機制）。
要跑草稿用專屬 config：

```bash
pnpm --dir e2e exec playwright test --config=playwright.draft.config.ts draft/<檔名>.spec.ts
```

- baseURL、retries 等繼承自主 config。
- 草稿**不含** setup project：需要 shopper/admin storageState 的草稿，先跑過主 suite 的
  setup（`pnpm --dir e2e exec playwright test --project=setup`），或在草稿內自己登入。

## 轉正條件（缺一不可）

1. 草稿連跑 3 次 3/3 綠
2. `pnpm --dir e2e lint:spec` 0 違規
3. `e2e-review` 獨立審查 Pass ＋ 人拍板
4. 全套 `pnpm --dir e2e test` 綠（抓「改共用 POM 連累其他 spec」——POM 進版控不能 drop，
   只有全套抓得到；全套只在轉正前跑，草稿期迭代不跑）

過了才把檔搬進 `tests/<身份目錄>/`（POM 搬進 `tests/pages/`），搬完重跑 3/3 ＋全套再 commit。
