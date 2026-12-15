import { OrdersPage } from '../pages/orders.page'
import { test } from '../../fixtures/auth'
import { createOrder, payOrder } from '../../api/orders'

// 旅程 3:owner 取消自己的訂單 → 狀態變 cancelled(PRD F8)。
// 身份:freshShopperPage(fixtures/auth 的每測全新 shopper——會改狀態的測試
// 不用共用 storageState,避免訂單/通知歷史跨測試污染)。
// 資料:createOrder + payOrder 走到真實流程的終點 paid——取消不可逆,絕不碰別的測試的訂單。
test.describe('Cancel order journey', () => {
  test('owner cancels their own paid order and sees it cancelled', async ({
    freshShopperPage: page
  }) => {
    const ordersPage = new OrdersPage(page)

    // create order
    const order = await createOrder(page.request)
    await payOrder(page.request, order.id)

    // go to order page and cancel
    await ordersPage.open()
    await ordersPage.waitForRow(order.id)
    await ordersPage.expectStatus(order.id, 'paid')

    // click cancel(dialog 掛載在 page object 內部,先 accept 再點)
    await ordersPage.cancel(order.id)
    // positive assertion
    await ordersPage.expectStatus(order.id, 'cancelled')
    // negative assertion
    await ordersPage.expectCancelHidden(order.id)
  })
})
