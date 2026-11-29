import { expect } from '@playwright/test'

import { test } from '../../fixtures/auth'

// 併發搶庫存：兩個真實身份同時對 stock=1 的商品下單，恰好一勝一敗。
//
// 為什麼跑五輪：Promise.all 的賽跑視窗比嚴格 Barrier 寬鬆，單次通過
// 不代表競爭條件被反覆轟炸——五輪提高抓到真交錯的機率，後端防線
// 退化時這條會先紅。
// 每輪由 adminApi 把 Race Widget 庫存重置回 1（seed 只在 setup 跑一次，
// 上一輪的勝者已扣掉它，不重置就會 409×2 空轉）。
// 勝負判準與 pytest 門禁（test_order_stock_race.py）一致：恰好 [200, 409]。
test.describe('Concurrent Order Stock Contention', () => {
  test('two shoppers racing for full remaining stock: only one succeeds (5 rounds)', async ({
    shopperApi,
    freshShopperPage,
    adminApi
  }) => {
    const products = await (
      await adminApi.get('/api/products?q=E2E Race Widget')
    ).json()
    expect(products.length).toBeGreaterThan(0)
    const target = products[0]

    for (let round = 1; round <= 5; round++) {
      // 每輪重置庫存（上一輪的勝者已扣掉它）
      const reset = await adminApi.patch(`/api/products/${target.id}`, {
        data: { stock: 1 }
      })
      expect(
        reset.ok(),
        `round ${round}: admin stock reset failed`
      ).toBeTruthy()

      const payload = {
        items: [{ product_id: target.id, quantity: 1 }]
      }

      const [res1, res2] = await Promise.all([
        shopperApi.post('/api/orders', { data: payload }),
        freshShopperPage.request.post('/api/orders', { data: payload })
      ])

      const statuses = [res1.status(), res2.status()].sort((a, b) => a - b)
      expect(statuses[0], `round ${round}: winner should be 200`).toBe(200)
      // 後端契約釘死 409（庫存不足）——400 只屬於重複商品，這裡不可能
      expect(
        statuses[1],
        `round ${round}: loser should be 409 (got ${statuses[1]})`
      ).toBe(409)
    }
  })
})
