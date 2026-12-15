import { expect } from '@playwright/test'

import { OrdersPage } from '../pages/orders.page'
import { test } from '../../fixtures/auth'
import { createOrder, payOrder } from '../../api/orders'

test.describe('Network Resilience', () => {
  test('shopper cancels order after offline recovery', async ({
    freshShopperPage: page
  }) => {
    const ordersPage = new OrdersPage(page)

    // 1. 造資料:建立一筆已付款訂單
    const order = await createOrder(page.request)
    await payOrder(page.request, order.id)

    // 2. 進入訂單頁面,確認該訂單為 paid 狀態
    await ordersPage.open()
    await ordersPage.waitForRow(order.id)
    await ordersPage.expectStatus(order.id, 'paid')

    // Step A: 模擬斷網
    await page.context().setOffline(true)

    // Step B: 觸發取消(dialog 掛載在 page object 內部)
    await ordersPage.cancel(order.id)
    // Step C: 斷言在斷網下,訂單狀態仍然是 'paid'(且取消按鈕依然存在)
    await ordersPage.expectStatus(order.id, 'paid')
    await ordersPage.expectCancelVisible(order.id)
    // Step D: 恢復網路並再次點擊取消
    await page.context().setOffline(false)
    await ordersPage.cancel(order.id)
    // Step E: 斷言最終狀態成功變成 'cancelled'
    await ordersPage.expectStatus(order.id, 'cancelled')
    await ordersPage.expectCancelHidden(order.id)
  })

  test('orders page loads under slow API response', async ({
    freshShopperPage: page
  }) => {
    const ordersPage = new OrdersPage(page)

    // 1. 造資料:建立一筆訂單
    const order = await createOrder(page.request)

    // Step A: 使用 page.route 攔截訂單 API,延遲 1500ms 後放行
    await page.route('**/api/orders**', async (route) => {
      await new Promise((r) => setTimeout(r, 1500))
      await route.continue()
    })
    await ordersPage.open()
    await ordersPage.waitForRow(order.id, 10_000)

    // Step C: 清理 route 攔截
    await page.unroute('**/api/orders**')
  })

  test('transient cancel failure recovers on retry', async ({
    freshShopperPage: page
  }) => {
    const ordersPage = new OrdersPage(page)

    // 1. 造資料:建立一筆已付款訂單
    const order = await createOrder(page.request)
    await payOrder(page.request, order.id)

    await ordersPage.open()
    await ordersPage.waitForRow(order.id)
    await ordersPage.expectStatus(order.id, 'paid')

    // Step A: 設一個計數器 let attempts = 0,並攔截 '**/api/orders/*/cancel'
    let attempts = 0
    await page.route('**/api/orders/*/cancel', async (route) => {
      attempts += 1
      if (attempts === 1) {
        await route.abort('failed')
      } else {
        await route.continue()
      }
    })

    // Step B: 第 1 次點擊取消,斷言狀態仍為 'paid'
    await ordersPage.cancel(order.id)
    await ordersPage.expectStatus(order.id, 'paid')
    // Step C: 第 2 次點擊取消,斷言狀態變成 'cancelled' 且 expect(attempts).toBe(2)
    await ordersPage.cancel(order.id)
    await ordersPage.expectStatus(order.id, 'cancelled')
    expect(attempts).toBe(2)
  })
})
