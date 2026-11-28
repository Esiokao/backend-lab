import { expect } from '@playwright/test'

import { test } from '../../fixtures/auth'
import { createOrder, payOrder } from '../../api/orders'

test.describe('Network Resilience', () => {
  test('shopper cancels order after offline recovery', async ({
    freshShopperPage: page
  }) => {
    // 1. 造資料：建立一筆已付款訂單
    const order = await createOrder(page.request)
    await payOrder(page.request, order.id)

    // 2. 進入訂單頁面，確認該訂單為 paid 狀態
    await page.goto('/app/orders')
    const row = page.locator('tr', { has: page.getByText(`#${order.id}`) })
    await expect(row.locator('.status-badge')).toHaveText('paid')

    // ─── 接下來換你寫 ───
    // Step A: 模擬斷網
    //   提示：await page.context().setOffline(true)
    await page.context().setOffline(true)

    // Step B: 準備 dialog 處理並觸發取消
    //   提示：page.once('dialog', async (dialog) => { await dialog.accept() })
    //   提示：await row.getByLabel(`Cancel order ${order.id}`).click()
    page.once('dialog', async (dialog) => {
      await dialog.accept()
    })
    await row.getByLabel(`Cancel order ${order.id}`).click()
    // Step C: 斷言在斷網下，訂單狀態仍然是 'paid'（且取消按鈕依然存在）
    await expect(row.locator('.status-badge')).toHaveText('paid')
    await expect(row.getByLabel(`Cancel order ${order.id}`)).toBeVisible()
    // Step D: 恢復網路並再次點擊取消
    //   提示：await page.context().setOffline(false)
    await page.context().setOffline(false)
    page.once('dialog', async (dialog) => {
      await dialog.accept()
    })
    await row.getByLabel(`Cancel order ${order.id}`).click()
    // Step E: 斷言最終狀態成功變成 'cancelled'
    await expect(row.locator('.status-badge')).toHaveText('cancelled')
    await expect(row.getByLabel(`Cancel order ${order.id}`)).toBeHidden()
  })

  test('orders page loads under slow API response', async ({
    freshShopperPage: page
  }) => {
    // 1. 造資料：建立一筆訂單
    const order = await createOrder(page.request)

    // ─── 接下來換你寫 ───
    // Step A: 使用 page.route('c, ...) 攔截訂單 API，延遲 1500ms 後放行
    await page.route('**/api/orders**', async (route) => {
      await new Promise((r) => setTimeout(r, 1500))
      await route.continue()
    })
    //   提示：await new Promise((r) => setTimeout(r, 1500))
    //   提示：await route.continue()
    await page.goto('/app/orders')
    const row = page.locator('tr', { has: page.getByText(`#${order.id}`) })
    await expect(row).toBeVisible({ timeout: 10_000 })
    // Step B: 前往 /app/orders，斷言訂單 row 最終有顯示出來（timeout 設 10_000）

    // Step C: 清理 route 攔截
    //   提示：await page.unroute('**/api/orders**')
    await page.unroute('**/api/orders**')
  })

  test('transient cancel failure recovers on retry', async ({
    freshShopperPage: page
  }) => {
    // 1. 造資料：建立一筆已付款訂單
    const order = await createOrder(page.request)
    await payOrder(page.request, order.id)

    await page.goto('/app/orders')
    const row = page.locator('tr', { has: page.getByText(`#${order.id}`) })
    await expect(row.locator('.status-badge')).toHaveText('paid')

    // ─── 接下來換你寫 ───
    // Step A: 設一個計數器 let attempts = 0，並攔截 '**/api/orders/*/cancel'
    //   提示：attempts === 1 時呼叫 await route.abort('failed')，之後呼叫 await route.continue()
    let attempts = 0
    await page.route('**/api/orders/*/cancel', async (route) => {
      attempts += 1
      if (attempts === 1) {
        await route.abort('failed')
      } else {
        await route.continue()
      }
    })

    // Step B: 第 1 次點擊取消（記得掛 page.once('dialog', ...)），斷言狀態仍為 'paid'
    page.once('dialog', async (dialog) => {
      await dialog.accept()
    })
    await row.getByRole('button', { name: 'Cancel order' }).click()
    await expect(row.getByRole('cell', { name: 'paid' })).toBeVisible()
    // Step C: 第 2 次點擊取消（再掛一次 dialog），斷言狀態變成 'cancelled' 且 expect(attempts).toBe(2)
    page.once('dialog', async (dialog) => {
      await dialog.accept()
    })
    await row.getByRole('button', { name: 'Cancel order' }).click()
    await expect(row.getByRole('cell', { name: 'cancelled' })).toBeVisible()
    expect(attempts).toBe(2)
  })
})
