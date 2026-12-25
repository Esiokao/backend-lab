#!/usr/bin/env node
// summarize-usage：解析 e2e report.json（report-1 格式），輸出 token / cache /
// 預估美元花費的 Markdown 表格，讓夜間 Agentic E2E 與 Explore 的成本完全透明。
//
// 用法：node scripts/summarize-usage.mjs [path-to-report.json]

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

function fmtInt(n) {
  return Number(n || 0).toLocaleString('en-US')
}

function fmtUsd(cost, seen) {
  if (!seen || cost === undefined || !Number.isFinite(cost)) return '—'
  return `$${cost.toFixed(4)}`
}

function escapeCell(value) {
  return String(value ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
}

function testLabel(result) {
  if (Array.isArray(result.titlePath) && result.titlePath.length > 0) {
    return result.titlePath.join(' › ')
  }
  return result.file ?? result.id ?? 'untitled'
}

function replayLabel(modes) {
  if (modes.size === 0) return '—'
  const ordered = ['self-finalized', 'agent-concluded', 'missed']
  const parts = []
  for (const mode of ordered) {
    if (modes.has(mode)) parts.push(`${mode} (${modes.get(mode)})`)
  }
  for (const [mode, count] of modes.entries()) {
    if (!ordered.includes(mode)) parts.push(`${mode} (${count})`)
  }
  return parts.join(', ')
}

function accumulateSteps(steps, target) {
  for (const step of steps ?? []) {
    if (step?.kind !== 'agent') continue
    const model = step.model
    const calls = model?.calls ?? step.metrics?.modelCalls ?? 0
    target.calls += calls
    target.inputTokens += model?.inputTokens ?? 0
    target.cachedTokens += model?.cacheReadTokens ?? 0
    target.outputTokens += model?.outputTokens ?? 0
    if (typeof model?.estimatedCostUsd === 'number') {
      target.costUsd += model.estimatedCostUsd
      target.costSeen = true
    }
    const mode = step.cache?.mode
    if (mode) {
      target.replayModes.set(mode, (target.replayModes.get(mode) ?? 0) + 1)
    }
  }
}

export function summarizeReport(report) {
  const run = report?.run ?? {}
  const results = Array.isArray(run.results) ? run.results : []
  const lines = []

  const totals = {
    calls: 0,
    inputTokens: 0,
    cachedTokens: 0,
    outputTokens: 0,
    costUsd: 0,
    costSeen: false,
    replayModes: new Map()
  }

  if (results.length > 0) {
    lines.push('### Token & Cost Breakdown')
    lines.push('')
    lines.push(
      '| Test | Status | Replay | Calls | Input | Cached | Output | Est. USD |'
    )
    lines.push('|---|---|---|---:|---:|---:|---:|---:|')

    for (const result of results) {
      const row = {
        calls: 0,
        inputTokens: 0,
        cachedTokens: 0,
        outputTokens: 0,
        costUsd: 0,
        costSeen: false,
        replayModes: new Map()
      }
      const attempts = Array.isArray(result.attempts) ? result.attempts : []
      for (const attempt of attempts) {
        accumulateSteps(attempt?.steps, row)
      }

      totals.calls += row.calls
      totals.inputTokens += row.inputTokens
      totals.cachedTokens += row.cachedTokens
      totals.outputTokens += row.outputTokens
      if (row.costSeen) {
        totals.costUsd += row.costUsd
        totals.costSeen = true
      }
      for (const [mode, count] of row.replayModes.entries()) {
        totals.replayModes.set(
          mode,
          (totals.replayModes.get(mode) ?? 0) + count
        )
      }

      lines.push(
        `| ${escapeCell(testLabel(result))} | ${escapeCell(result.status ?? '—')} | ${escapeCell(replayLabel(row.replayModes))} | ${fmtInt(row.calls)} | ${fmtInt(row.inputTokens)} | ${fmtInt(row.cachedTokens)} | ${fmtInt(row.outputTokens)} | ${fmtUsd(row.costUsd, row.costSeen)} |`
      )
    }

    lines.push(
      `| **Total** | — | ${escapeCell(replayLabel(totals.replayModes))} | **${fmtInt(totals.calls)}** | **${fmtInt(totals.inputTokens)}** | **${fmtInt(totals.cachedTokens)}** | **${fmtInt(totals.outputTokens)}** | **${fmtUsd(totals.costUsd, totals.costSeen)}** |`
    )
  } else if (run.usage) {
    const modelTokens = run.usage.modelTokens ?? 0
    const cachedTokens = run.usage.modelCachedTokens ?? 0
    const costSeen = typeof run.usage.estimatedCostUsd === 'number'
    lines.push('### Token & Cost Summary')
    lines.push('')
    lines.push(
      `- **Total tokens**: ${fmtInt(modelTokens)} (cached: ${fmtInt(cachedTokens)})`
    )
    lines.push(
      `- **Est. USD**: ${fmtUsd(run.usage.estimatedCostUsd, costSeen)}`
    )
  }

  const explore = run.explore
  if (explore) {
    const findings = Array.isArray(explore.findings) ? explore.findings : []
    if (lines.length > 0) lines.push('')
    lines.push('### Explore Findings')
    lines.push('')
    if (findings.length === 0) {
      lines.push('- No findings reported.')
    } else {
      for (const finding of findings) {
        const kind = finding?.kind ?? 'finding'
        const severity = finding?.severity ?? '?'
        const title = escapeCell(finding?.title ?? 'untitled')
        lines.push(`- [${kind} / sev ${severity}] ${title}`)
      }
    }
    if (explore.assessment) {
      lines.push('')
      lines.push(`**Assessment**: ${escapeCell(explore.assessment)}`)
    }
  }

  return lines.join('\n')
}

const isMain =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const reportPath = resolve(process.argv[2] ?? '.e2e/report.json')
  try {
    const raw = readFileSync(reportPath, 'utf8')
    const report = JSON.parse(raw)
    const output = summarizeReport(report)
    if (output) console.log(output)
  } catch (err) {
    console.error(`summarize-usage: 無法讀取 ${reportPath}: ${err.message}`)
    process.exitCode = 1
  }
}
