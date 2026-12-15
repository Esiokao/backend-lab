// 旅程 4:shopper 下單(API)→ admin 在後台看到 → 推進狀態機。
// 身份:page = admin(project 的 storageState);shopperApi = 全新 shopper(fixtures/auth.ts)。
// 造資料:api/orders.ts 的 createOrder(契約知識集中一處)。
import { expect } from '@playwright/test'

import { AdminOrdersPage } from '../pages/admin-orders.page'
import { test } from '../../fixtures/auth'
import { createOrder } from '../../api/orders'

test.describe('Admin orders journey', () => {
  // page = admin project 的分頁;shopperApi = fixtures 給的全新 shopper client。
  // 不需要 browser——身份不再靠開瀏覽器造。
  test('admin sees a fresh shopper order and advances unpaid to paid', async ({
    page,
    shopperApi
  }) => {
    const adminOrders = new AdminOrdersPage(page)

    // ① shopper 身份(fixture 封裝)+ 造資料(API wrapper)——測試只說「我要一筆訂單」
    const order = await createOrder(shopperApi)

    // ② admin 開後台,用 user ID 篩出這筆(列表 id 正序,不篩會翻不到頁)
    await adminOrders.open()
    await adminOrders.filterByUserId(order.user_id)

    await adminOrders.waitForRow(order.id)
    await adminOrders.expectStatus(order.id, 'unpaid')

    // ③ 推進狀態機:unpaid → paid(ALLOWED_TRANSITIONS 的合法第一步)
    await adminOrders.setStatus(order.id, 'paid')

    await adminOrders.expectStatus(order.id, 'paid')
    await expect(
      page.getByLabel(`Change status for order ${order.id}`)
    ).toHaveValue('paid')
  })
})
