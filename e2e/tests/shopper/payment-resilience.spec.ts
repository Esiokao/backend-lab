import { expect } from '@playwright/test'

import { test } from '../../fixtures/auth'
import { createOrder, payOrder } from '../../api/orders'

test.describe('Payment Resilience journey', () => {
  test('paying an already-paid order is rejected or idempotent', async ({
    shopperApi
  }) => {
    // 1. 造資料：建立並完成付款一筆訂單
    const order = await createOrder(shopperApi)
    await payOrder(shopperApi, order.id)

    // Step A: 再次對同一筆訂單打 POST /api/orders/${order.id}/pay（帶假 receipt: 'dup-receipt'）
    const res = await shopperApi.post(`/api/orders/${order.id}/pay`, {
      data: {
        receipt: 'dup-receipt'
      }
    })

    // Step B: 斷言 status 被擋下（例如 [400, 409].includes(res.status())）
    expect([400, 409].includes(res.status())).toBe(true)
    // Step C: 查詢 GET /api/orders/${order.id}，斷言訂單狀態仍是 'paid'
    const orderRes = await shopperApi.get(`/api/orders/${order.id}`)
    const orderStatus = await orderRes.json().then((body) => body['status'])
    expect(orderStatus).toBe('paid')
  })

  test('invalid payment receipt is rejected and order stays unpaid', async ({
    shopperApi
  }) => {
    // 1. 造資料：建立一筆未付款訂單
    const order = await createOrder(shopperApi)

    // 送出無效 receipt 到 POST /api/orders/${order.id}/pay
    const res = await shopperApi.post(`/api/orders/${order.id}/pay`, {
      data: { receipt: 'invalid-receipt' }
    })

    expect([400, 401, 422]).toContain(res.status())

    const orderRes = await shopperApi.get(`/api/orders/${order.id}`)
    const orderStatus = await orderRes.json().then((body) => body['status'])
    expect(orderStatus).toBe('unpaid')
  })

  test('payment intent for a cancelled order is rejected and order stays cancelled', async ({
    shopperApi
  }) => {
    // 1. 造資料：建立訂單並取消
    const order = await createOrder(shopperApi)
    const cancelRes = await shopperApi.post(`/api/orders/${order.id}/cancel`)
    expect(cancelRes.status()).toBe(200)

    // Step A: 嘗試對已取消訂單打 POST /api/orders/${order.id}/payment-intent
    const res = await shopperApi.post(`/api/orders/${order.id}/payment-intent`)
    // Step B: 斷言回傳 400 或 409（不能為已取消訂單產生付款意圖）
    expect([400, 409]).toContain(res.status())
    // Step C: 查詢 GET /api/orders/${order.id}，斷言訂單狀態仍是 'cancelled'
    const orderRes = await shopperApi.get(`/api/orders/${order.id}`)
    const orderStatus = await orderRes.json().then((body) => body['status'])
    expect(orderStatus).toBe('cancelled')
  })

  test('provider decline: order stays unpaid then retry succeeds', async ({
    shopperApi
  }) => {
    const order = await createOrder(shopperApi)
    const intent = await shopperApi.post(
      `/api/orders/${order.id}/payment-intent`
    )
    const token = (await intent.json()).token

    const declined = await shopperApi.post('/api/mock-provider/pay', {
      data: { token, simulate: 'decline' }
    })
    expect(declined.status()).toBe(402)

    const orderRes = await shopperApi.get(`/api/orders/${order.id}`)
    expect((await orderRes.json()).status).toBe('unpaid')

    const retry = await shopperApi.post('/api/mock-provider/pay', {
      data: { token }
    })
    expect(retry.status()).toBe(200)
    const receipt = (await retry.json()).receipt
    const pay = await shopperApi.post(`/api/orders/${order.id}/pay`, {
      data: { receipt }
    })
    expect((await pay.json()).order.status).toBe('paid')
  })
})
