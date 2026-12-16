import { expect } from '@playwright/test'

import { test } from '../../fixtures/auth'
import { createOrder } from '../../api/orders'
import { OrdersPage } from '../pages/orders.page'
import { PayOrderModalPage } from '../pages/pay-order-modal.page'

test.describe('F5b Payment Retry & F5c Pay Strip', () => {
  test('provider decline keeps order unpaid, then retry succeeds via PayOrderModal', async ({
    freshShopperPage: page
  }) => {
    const order = await createOrder(page.request)
    const orders = new OrdersPage(page)
    const payModal = new PayOrderModalPage(page)

    await orders.open()
    await orders.waitForRow(order.id)
    await orders.expectStatus(order.id, 'unpaid')

    // F5c: Open PayOrderModal from the unpaid order row
    await payModal.openFromOrderRow(order.id)

    // F5b: Simulate provider decline on the first mock-provider/pay call
    let declineOnce = true
    await page.route('**/api/mock-provider/pay', async (route) => {
      if (declineOnce) {
        declineOnce = false
        await route.fulfill({
          status: 402,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'Card declined by provider' })
        })
        return
      }
      await route.continue()
    })

    const declineResPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/mock-provider/pay') && res.status() === 402
    )
    await payModal.submit(order.id)
    await declineResPromise

    await expect(payModal.errorMessage(order.id)).toBeVisible()
    await expect(page.locator('.status-badge')).toHaveText('unpaid')

    // Retry payment: all 3 steps succeed (payment-intent -> mock-provider/pay -> orders/{id}/pay)
    const payResPromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/api/orders/${order.id}/pay`) &&
        res.status() === 200
    )
    await payModal.submit(order.id)
    await payResPromise

    await expect(payModal.dialog(order.id)).toBeHidden()
    await expect(page.locator('.status-badge')).toHaveText('paid')
    await orders.open()
    await orders.expectStatus(order.id, 'paid')
    await expect(payModal.payButton(order.id)).toBeHidden()
  })
})
