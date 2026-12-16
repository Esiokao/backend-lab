import { expect, type Page } from '@playwright/test'

import { createOrder } from '../../api/orders'
import { test } from '../../fixtures/auth'
import { OrdersPage } from '../pages/orders.page'
import { PayOrderModalPage } from '../pages/pay-order-modal.page'

// F5d 雙分頁競爭（同訂單付款）——L2 Full-track（金流＋併發）。
// test-plan：e2e/specs/test-plan-f5d-dual-tab.md（閘門 1 已核可）。
// S1 主線：A 付款後，B 的過期 Pay modal 必須優雅失敗並同步狀態。
// S2 競爭：兩分頁同時按 Pay——不變量「恰好一邊成功、恰好一筆 200」。
// ⚠️ S2 兩邊都失敗 ≠ flake：訂單可能卡在付不出去（疑似 bug → 停手上報，
//    不准放寬斷言讓它過）。

// /pay 的精確比對：單用 includes(`/orders/{id}/pay`) 會連 payment-intent 誤中
// （`/orders/5/pay` 是 `/orders/5/payment-intent` 的前綴）。
function payUrl(orderId: number): RegExp {
  return new RegExp(`/api/orders/${orderId}/pay$`)
}

// 任一分頁的終態：成功 = dialog 關閉；失敗 = 錯誤訊息可見。
// 兩邊都等不到 = timeout（15s）——交給斷言當疑似 bug 處理，不猜誰贏。
async function outcome(
  modal: PayOrderModalPage,
  orderId: number
): Promise<'success' | 'failed' | 'timeout'> {
  return Promise.race([
    expect(modal.dialog(orderId))
      .toBeHidden({ timeout: 15_000 })
      .then(() => 'success' as const)
      .catch(() => 'timeout' as const),
    expect(modal.errorMessage(orderId))
      .toBeVisible({ timeout: 15_000 })
      .then(() => 'failed' as const)
      .catch(() => 'timeout' as const)
  ])
}

test.describe('F5d 雙分頁競爭（同訂單付款）', () => {
  test('S1: A 付款後，B 的過期 Pay modal 優雅失敗並同步狀態', async ({
    freshShopperPage: pageA
  }) => {
    const order = await createOrder(pageA.request)
    const ordersA = new OrdersPage(pageA)
    const payA = new PayOrderModalPage(pageA)

    // 第二分頁：同 context 同身份（notification-bell 的雙分頁技術）
    const pageB = await pageA.context().newPage()
    const ordersB = new OrdersPage(pageB)
    const payB = new PayOrderModalPage(pageB)

    // 起始狀態：兩分頁都在 /app/orders、同看一筆 unpaid 訂單、雙方 modal 都已打開
    // （B 的 modal 是「付款前開的」——這正是「過期分頁」的前提）
    await ordersA.open()
    await ordersA.waitForRow(order.id)
    await ordersA.expectStatus(order.id, 'unpaid')
    await ordersB.open()
    await ordersB.waitForRow(order.id)
    await ordersB.expectStatus(order.id, 'unpaid')
    await payA.openFromOrderRow(order.id)
    await payB.openFromOrderRow(order.id)

    // ① A 分頁完整走完三步（waitForResponse 釘 URL + status，缺一不可）
    const pay200 = pageA.waitForResponse(
      (res) => payUrl(order.id).test(res.url()) && res.status() === 200
    )
    await payA.submit(order.id)
    await pay200
    await expect(payA.dialog(order.id)).toBeHidden()
    // kb #3：Pay 是 link → A 已導航到詳情頁（列表 row 不存在），
    // 詳情頁直接斷言 badge（payment-retry 同款作法）。
    await expect(pageA.locator('.status-badge')).toHaveText('paid')

    // ② B 分頁按 Pay → intent 回 400（訂單已非 unpaid；只等 URL 不等 status
    //    會把 400 當成功——Critical Point）
    const intent400 = pageB.waitForResponse(
      (res) =>
        res.url().includes(`/api/orders/${order.id}/payment-intent`) &&
        res.status() === 400
    )
    await payB.submit(order.id)
    await intent400

    // ③ 核心斷言：優雅失敗——錯誤可見且非空、dialog 不關、無成功 toast
    await expect(payB.errorMessage(order.id)).toBeVisible()
    await expect(payB.errorMessage(order.id)).not.toHaveText('')
    await expect(payB.dialog(order.id)).toBeVisible()
    await expect(pageB.locator('.toast')).toBeHidden()

    // ④ 失敗後按 Cancel 是最常見的下一步：關窗 → reload → 狀態已同步、Pay 鈕消失
    await payB
      .dialog(order.id)
      .getByRole('button', { name: 'Cancel', exact: true })
      .click()
    await expect(payB.dialog(order.id)).toBeHidden()
    await ordersB.open()
    await ordersB.waitForRow(order.id)
    await ordersB.expectStatus(order.id, 'paid')
    await expect(payB.payButton(order.id)).toBeHidden()

    // ⑤ API 對帳（UI 說謊時的照妖鏡）
    const res = await pageA.request.get(`/api/orders/${order.id}`)
    expect(res.status()).toBe(200)
    expect((await res.json()).status).toBe('paid')
  })

  test('S2: 兩分頁同時按 Pay —— 恰好一邊成功、恰好一筆 200', async ({
    freshShopperPage: pageA
  }) => {
    const order = await createOrder(pageA.request)
    const ordersA = new OrdersPage(pageA)
    const payA = new PayOrderModalPage(pageA)

    const pageB = await pageA.context().newPage()
    const ordersB = new OrdersPage(pageB)
    const payB = new PayOrderModalPage(pageB)

    // 起始狀態：雙方 modal 都開在 unpaid 訂單上，尚未有人付款
    await ordersA.open()
    await ordersA.waitForRow(order.id)
    await ordersA.expectStatus(order.id, 'unpaid')
    await ordersB.open()
    await ordersB.waitForRow(order.id)
    await ordersB.expectStatus(order.id, 'unpaid') // 對稱 S1：B 也確認起始 unpaid
    await payA.openFromOrderRow(order.id)
    await payB.openFromOrderRow(order.id)

    // 收集全場 POST /orders/{id}/pay 的 200（雙重收款的照妖鏡）
    const paid200: string[] = []
    const collect = (page: Page, tag: string): void => {
      page.on('response', (res) => {
        if (payUrl(order.id).test(res.url()) && res.status() === 200) {
          paid200.push(tag)
        }
      })
    }
    collect(pageA, 'A')
    collect(pageB, 'B')

    // 同時按 Pay（interleave 順序不可測，結果不變量可測——斷言終態不誰先）
    await Promise.all([payA.submit(order.id), payB.submit(order.id)])

    const [outA, outB] = await Promise.all([
      outcome(payA, order.id),
      outcome(payB, order.id)
    ])

    // 不變量：恰好一勝一敗。
    // 兩勝 = 雙重收款；兩敗/timeout = 訂單卡在付不出去（疑似 bug，停手上報）
    expect([outA, outB].filter((o) => o === 'success')).toHaveLength(1)
    expect([outA, outB].filter((o) => o === 'failed')).toHaveLength(1)

    // 全場恰好一筆 /pay 回 200（輸家可能死在 intent 400 或 provider 409，
    // 都是合法失敗——本斷言只認「勝利的 200 數量」）
    expect(paid200).toHaveLength(1)

    // 終態：UI（重載後顯示 paid）+ API 對帳
    await ordersA.open()
    await ordersA.waitForRow(order.id)
    await ordersA.expectStatus(order.id, 'paid')
    const res = await pageA.request.get(`/api/orders/${order.id}`)
    expect(res.status()).toBe(200)
    expect((await res.json()).status).toBe('paid')
  })
})
