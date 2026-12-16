import { defineConfig } from '@playwright/test'

import base from './playwright.config'

// 草稿區專用 config：testDir 指到 ./draft（主 config 是 ./tests，掃不到 draft——
// 這正是「草稿不進正式 suite、不進 CI」的機制，見 draft/README.md）。
//
// 跑法：pnpm --dir e2e exec playwright test --config=playwright.draft.config.ts draft/<file>
//
// 注意：
// - 不掛 setup project（草稿不該依賴種子資料的自動注入；需要 storageState 就先跑主 suite
//   的 --project=setup，或在草稿內自己登入）。
// - reporter 只留 list：不寫 results/e2e.xml，避免覆寫正式 suite 的 junit 產物。
export default defineConfig({
  ...base,
  testDir: './draft',
  reporter: [['list']],
  // 只收 spec 檔——`/.*/` 會把 README.md 也當測試檔載入直接炸。
  projects: [{ name: 'draft', testMatch: /.*\.spec\.ts$/ }]
})
