import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { summarizeReport } from './summarize-usage.mjs'

describe('summarizeReport', () => {
  it('summarizes mixed cached and live run results with estimated USD', () => {
    const report = {
      run: {
        results: [
          {
            titlePath: ['Checkout journey', 'from storefront to a paid order'],
            status: 'passed',
            attempts: [
              {
                steps: [
                  {
                    kind: 'agent',
                    cache: { mode: 'missed' },
                    metrics: { modelCalls: 5 },
                    model: {
                      calls: 5,
                      inputTokens: 40000,
                      cacheReadTokens: 20000,
                      outputTokens: 1200,
                      estimatedCostUsd: 0.0425
                    }
                  }
                ]
              }
            ]
          },
          {
            titlePath: ['Storefront semantic discovery', 'extracts pricing'],
            status: 'passed',
            attempts: [
              {
                steps: [
                  {
                    kind: 'locator'
                  },
                  {
                    kind: 'agent',
                    cache: { mode: 'self-finalized' },
                    metrics: { modelCalls: 0 }
                  },
                  {
                    kind: 'agent',
                    metrics: { modelCalls: 1 },
                    model: {
                      calls: 1,
                      inputTokens: 8000,
                      cacheReadTokens: 0,
                      outputTokens: 300,
                      estimatedCostUsd: 0.0075
                    }
                  }
                ]
              }
            ]
          }
        ]
      }
    }

    const md = summarizeReport(report)
    assert.match(md, /### Token & Cost Breakdown/)
    assert.match(md, /Checkout journey › from storefront to a paid order/)
    assert.match(
      md,
      /\| missed \(1\) \| 5 \| 40,000 \| 20,000 \| 1,200 \| \$0\.0425 \|/
    )
    assert.match(
      md,
      /\| self-finalized \(1\) \| 1 \| 8,000 \| 0 \| 300 \| \$0\.0075 \|/
    )
    assert.match(
      md,
      /\| \*\*Total\*\* \| — \| self-finalized \(1\), missed \(1\) \| \*\*6\*\* \| \*\*48,000\*\* \| \*\*20,000\*\* \| \*\*1,500\*\* \| \*\*\$0\.0500\*\* \|/
    )
  })

  it('reports zero calls for a strict-cache replay run', () => {
    const report = {
      run: {
        results: [
          {
            titlePath: ['Checkout journey', 'from storefront to a paid order'],
            status: 'passed',
            attempts: [
              {
                steps: [
                  {
                    kind: 'agent',
                    cache: { mode: 'self-finalized' },
                    metrics: { modelCalls: 0 }
                  }
                ]
              }
            ]
          }
        ]
      }
    }

    const md = summarizeReport(report)
    assert.match(md, /\| self-finalized \(1\) \| 0 \| 0 \| 0 \| 0 \| — \|/)
    assert.match(md, /\*\*0\*\*/)
  })

  it('falls back to run.usage and lists findings for explore reports', () => {
    const report = {
      run: {
        results: [],
        usage: {
          modelTokens: 64200,
          modelCachedTokens: 31000,
          estimatedCostUsd: 0.0812
        },
        explore: {
          findings: [
            {
              kind: 'issue',
              severity: 4,
              title: 'Empty cart allows clicking checkout'
            },
            {
              kind: 'warning',
              severity: 2,
              title: 'Low contrast helper label'
            }
          ],
          assessment: 'Found one high-severity checkout state issue.'
        }
      }
    }

    const md = summarizeReport(report)
    assert.match(md, /### Token & Cost Summary/)
    assert.match(md, /64,200 \(cached: 31,000\)/)
    assert.match(md, /\$0\.0812/)
    assert.match(md, /### Explore Findings/)
    assert.match(md, /\[issue \/ sev 4\] Empty cart allows clicking checkout/)
    assert.match(md, /\[warning \/ sev 2\] Low contrast helper label/)
    assert.match(
      md,
      /\*\*Assessment\*\*: Found one high-severity checkout state issue\./
    )
  })
})
