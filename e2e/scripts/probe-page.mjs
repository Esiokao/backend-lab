#!/usr/bin/env node
// probe-page：0 token 黑盒頁面結構探測腳本。
// 用法：node scripts/probe-page.mjs <path> [guest|shopper|admin]
// 一次抓出目標頁面的 URL、title 與精簡 ariaSnapshot，取代 MCP 逐頁盲點來回。

import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const E2E_ROOT = resolve(fileURLToPath(new URL('../', import.meta.url)))
const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:5173'

const [, , targetPath = '/', role = 'guest'] = process.argv
const url = targetPath.startsWith('http')
  ? targetPath
  : `${BASE_URL.replace(/\/$/, '')}/${targetPath.replace(/^\//, '')}`

const authFile = resolve(E2E_ROOT, `.auth/${role}.json`)
const contextOptions = { ignoreHTTPSErrors: true }
if (role !== 'guest' && existsSync(authFile)) {
  contextOptions.storageState = authFile
}

const browser = await chromium.launch()
try {
  const context = await browser.newContext(contextOptions)
  const page = await context.newPage()
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15_000 })
  // 等 SPA 初次渲染穩定（不依賴 networkidle）
  await page
    .locator('main, #app, body')
    .first()
    .waitFor({ state: 'visible', timeout: 5_000 })
  await page.waitForTimeout(400)

  const title = await page.title()
  const finalUrl = page.url()
  const snapshot = await page.locator('body').ariaSnapshot()

  console.log(`URL: ${finalUrl}`)
  console.log(`TITLE: ${title}`)
  console.log('--- ARIA SNAPSHOT ---')
  console.log(snapshot)
} finally {
  await browser.close()
}
