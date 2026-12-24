#!/usr/bin/env node
// lint-spec：轉正前與 CI 的「程式檢查層」（文章 Day 19 階段 5 第一層）。
// 純規則、零依賴、零幻覺——擋的是 AI 產物最容易犯的明文錯誤。
//
// 用法：
//   node scripts/lint-spec.mjs              # 預設掃 tests/**/*.spec.ts 與 draft/**/*.ts
//   node scripts/lint-spec.mjs <file...>    # 只掃指定檔案（轉正時掃搬移後的 spec）
//
// 規則來源：e2e-team 寫法鐵律、e2e-review checklist、docs/qa-kb.md 踩雷。
// 誤擋比沒規則更糟（Day 6）——新增規則前先確認既有 spec 全綠通過本 lint。

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const E2E_ROOT = resolve(fileURLToPath(new URL('../', import.meta.url)))

// --- 規則表 -------------------------------------------------------------
// pattern 在「去註解後」的程式碼上比對（註解提及不算違規）。
const RULES = [
  {
    id: 'no-hardcoded-credential',
    // password: '...' / password = "..." — 憑證必須來自 helpers.ts / env，不准寫死
    pattern: /(password|passwd|pwd)\s*[:=]\s*['"`]/i,
    message:
      '寫死的憑證（改用 tests/helpers.ts 的 PASSWORD 或 env；.env 內容嚴禁進 context）'
  },
  {
    id: 'no-bare-id-locator',
    // 裸 id selector：page.locator('#foo') — 改版必死（e2e-team 鐵律：重用 POM／語意 locator）
    pattern: /\.locator\(\s*['"`]#/,
    message:
      '裸 id locator（改用 getByRole/getByTestId/getByLabel 或封裝進 POM）'
  },
  {
    id: 'no-networkidle',
    pattern: /networkidle/,
    message:
      'networkidle 等待（qa-kb #2：SPA re-render race，改用 waitForResponse + web-first assertion）'
  },
  {
    id: 'no-hardcoded-wait',
    pattern: /waitForTimeout\s*\(/,
    message:
      '硬編碼等待（改用 expect 的 web-first assertion 或 waitForResponse）'
  },
  {
    id: 'no-focused-tests',
    pattern: /\.(only|focus)\s*\(/,
    message: 'test.only/focus（會讓 CI 只跑這一條，等於整個 suite 沒在測）'
  },
  {
    id: 'no-skipped-tests',
    pattern: /\.(skip|fixme)\s*\(/,
    message:
      'skip/fixme（flake 一律開 issue 追根因，禁 skip/retry-until-green）'
  },
  {
    id: 'no-external-url',
    // 只打測試環境：spec 內不准出現 localhost/127.0.0.1 以外的絕對 URL
    pattern:
      /https?:\/\/(?!localhost(?::\d+)?(?:\/|$)|127\.0\.0\.1(?::\d+)?(?:\/|$))[\w.-]+/i,
    message: '測試環境以外的絕對 URL（只打測試環境，走 baseURL 相對路徑）'
  }
]

// --- 工具 ---------------------------------------------------------------

// 以空白取代註解內容（保留換行，行號不失真）。粗略但對 lint目的足夠：
// 字串內含 // 的行會被截斷，風險是漏報而非誤報，可接受。
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/[^\n]*/g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
}

function walk(dir, out = []) {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const e of entries) {
    const p = join(dir, e.name)
    if (e.isDirectory()) {
      if (e.name === 'node_modules') continue
      walk(p, out)
    } else if (/\.tsx?$/.test(e.name)) {
      out.push(p)
    }
  }
  return out
}

function defaultTargets() {
  return [
    // 同步納管 Playwright（*.spec.ts）、Runtime Agentic（*.e2e.ts）與 Bombadil（bombadil/*.ts），
    // 確保所有測試軌道都無法繞過憑證、skip/only、硬等與外部 URL 檢查。
    ...walk(join(E2E_ROOT, 'tests')).filter((f) => /\.(spec|e2e)\.ts$/.test(f)),
    ...walk(join(E2E_ROOT, 'bombadil')),
    ...walk(join(E2E_ROOT, 'draft')) // 草稿區全部 ts（含非 .spec 命名的試寫腳本）
  ]
}

// --- 主流程 -------------------------------------------------------------

const args = process.argv.slice(2)
const files = args.length ? args.map((f) => resolve(f)) : defaultTargets()

let violations = 0
for (const file of files) {
  let src
  try {
    src = readFileSync(file, 'utf8')
  } catch {
    console.error(`lint-spec: 無法讀取 ${file}`)
    process.exitCode = 2
    continue
  }
  const code = stripComments(src)
  const lines = code.split('\n')
  for (const rule of RULES) {
    lines.forEach((line, i) => {
      if (rule.pattern.test(line)) {
        violations++
        console.error(
          `${relative(E2E_ROOT, file)}:${i + 1}  [${rule.id}] ${rule.message}`
        )
      }
    })
  }
}

if (violations > 0) {
  console.error(`\nlint-spec: ${violations} 個違規——修好才准轉正／進 CI。`)
  process.exitCode = 1
} else {
  console.log(`lint-spec: ${files.length} 個檔案，0 違規。`)
}
