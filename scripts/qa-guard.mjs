#!/usr/bin/env node
// 通用 QA 安全防線（Day 6 三條防線：破壞性指令、憑證不進 context、對外寫入受控）。
// 可作為 ES module 被引用（import { matchGuard }），也可作為 CLI / Hook 執行：
//   1. CLI：node scripts/qa-guard.mjs <toolName> <commandOrPath>
//   2. Hook (stdin JSON)：echo '{"tool_name":"Bash","tool_input":{"command":"rm -rf /"}}' | node scripts/qa-guard.mjs

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const SUFFIX =
  '這不是失敗，是規則：把指令完整列給使用者、說明它會做什麼，由使用者執行；不要重試、不要繞路。'

const DESTRUCTIVE_PATTERNS = [
  { pattern: /\brm\s+-[a-zA-Z]*r[a-zA-Z]*f|\brm\s+-[a-zA-Z]*f[a-zA-Z]*r/, label: 'rm -rf' },
  { pattern: /\bgit\s+push\b[^\n]*(\s--force\b|\s-f\b)/, label: 'git push --force / -f' },
  { pattern: /\bgit\s+reset\s+--hard\b/, label: 'git reset --hard' },
  { pattern: /\bgit\s+clean\s+-[a-zA-Z]*f[a-zA-Z]*d|\bgit\s+clean\s+-[a-zA-Z]*d[a-zA-Z]*f/, label: 'git clean -fd' },
  { pattern: /\bdd\s+if=/, label: 'dd if=' },
]

const CREDENTIAL_BASH_PATTERN =
  /\b(cat|grep|head|tail|less|more|sed|awk)\b[^\n]*(\.env(?:\.(?:prod|e2e))?(?:\s|$|["']))/

const CREDENTIAL_PATH_PATTERN = /(^|[\\/])\.env(\.(prod|e2e))?$/

const EXTERNAL_WRITE_PATTERN =
  /\bcurl\b[^\n]*\s-X\s+(POST|PUT|DELETE|PATCH)\b/i

function extractCommand(input) {
  if (typeof input === 'string') return input
  if (input && typeof input === 'object') {
    if (typeof input.command === 'string') return input.command
    if (typeof input.CommandLine === 'string') return input.CommandLine
  }
  return ''
}

function extractPath(input) {
  if (typeof input === 'string') return input
  if (input && typeof input === 'object') {
    if (typeof input.path === 'string') return input.path
    if (typeof input.Path === 'string') return input.Path
    if (typeof input.file_path === 'string') return input.file_path
  }
  return ''
}

export function matchGuard(toolName, input) {
  const normalized = String(toolName || '').toLowerCase()

  if (normalized === 'bash' || normalized === 'run_command') {
    const cmd = extractCommand(input)
    if (!cmd) return null

    for (const { pattern, label } of DESTRUCTIVE_PATTERNS) {
      if (pattern.test(cmd)) {
        return `偵測到破壞性指令（${label}）。${SUFFIX}`
      }
    }

    if (CREDENTIAL_BASH_PATTERN.test(cmd)) {
      return `偵測到讀取憑證檔（.env / .env.prod / .env.e2e）的指令，只可回報檔案是否存在。${SUFFIX}`
    }

    if (EXTERNAL_WRITE_PATTERN.test(cmd)) {
      return `偵測到未封裝的對外寫入指令（curl -X POST/PUT/DELETE/PATCH），請先封裝或詢問使用者。${SUFFIX}`
    }
  }

  if (normalized === 'read' || normalized === 'read_file') {
    const filePath = extractPath(input)
    if (filePath && CREDENTIAL_PATH_PATTERN.test(filePath)) {
      return `禁止讀取憑證檔（${filePath}），只可回報檔案是否存在。${SUFFIX}`
    }
  }

  return null
}

// 僅在直接以 CLI / Hook 執行時處理 args 或 stdin
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  let toolName = process.argv[2]
  let input = process.argv.slice(3).join(' ')

  if (!toolName) {
    try {
      const raw = readFileSync(0, 'utf8').trim()
      if (raw) {
        const parsed = JSON.parse(raw)
        toolName = parsed.tool_name || parsed.toolName || ''
        input = parsed.tool_input ?? parsed.input ?? ''
      }
    } catch {
      process.exit(0)
    }
  }

  const reason = matchGuard(toolName, input)
  if (reason) {
    console.error(reason)
    process.exit(2)
  }
}
