import { expect } from '@playwright/test'

import { test } from '../../fixtures/auth'

test.describe('Concurrent Order Stock Contention', () => {
  test('two shoppers racing for full remaining stock: only one succeeds', async ({
    shopperApi,
    freshShopperPage
  }) => {
    const products = await (
      await shopperApi.get('/api/products?q=E2E Race Widget')
    ).json()
    expect(products.length).toBeGreaterThan(0)

    const target = products[0]
    expect(target.stock).toBe(1)

    const payload = {
      items: [{ product_id: target.id, quantity: 1 }]
    }

    const [res1, res2] = await Promise.all([
      shopperApi.post('/api/orders', { data: payload }),
      freshShopperPage.request.post('/api/orders', { data: payload })
    ])

    const statuses = [res1.status(), res2.status()].sort((a, b) => a - b)
    expect(statuses[0]).toBe(200)
    expect([400, 409]).toContain(statuses[1])
  })
})
