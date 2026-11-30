import { expect, test } from '@playwright/test'

// 舊搜尋的慢回應不能蓋掉新搜尋的結果（StorefrontView listEpoch）。
// 反證：拿掉 fetchProducts 的 `if (myEpoch !== listEpoch) return` 這支要紅。
test.describe('Search epoch Journey', () => {
  ;(test('stale search response does not overwrite newer search', async ({
    page
  }) => {
    const SLOW_Q = 'E2E Widget B'
    const FAST_Q = 'E2E Widget A'

    const isProductList = (url: URL, q: string) =>
      url.pathname === '/api/products' && url.searchParams.get('q') === q

    // 只放慢「搜 B」這一支，其他請求不動
    await page.route(
      (url) => isProductList(url, SLOW_Q),
      async (route) => {
        await new Promise((r) => setTimeout(r, 2000))
        await route.continue()
      }
    )

    const order: string[] = []
    page.on('response', (res) => {
      const url = new URL(res.url())
      if (isProductList(url, SLOW_Q)) order.push('slow')
      if (isProductList(url, FAST_Q)) order.push('fast')
    })

    await page.goto('/')
    await expect(page.locator('.product-name').first()).toBeVisible()

    const search = page.getByLabel('Search products')
    const slowDone = page.waitForResponse((res) =>
      isProductList(new URL(res.url()), SLOW_Q)
    )

    // 1. 搜 B（會卡 2 秒）
    await search.fill(SLOW_Q)
    await search.press('Enter')

    // 2. 馬上改搜 A（正常速度）
    await search.fill(FAST_Q)
    await search.press('Enter')

    const names = page.locator('.product-name')
    await expect(names).toHaveText([FAST_Q])

    // 3. 等舊的 B 回來，給它機會蓋畫面
    await slowDone
    await page.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r))
        )
    )

    // 確認真的是「新的先回、舊的後回」，不然這支沒測到亂序
    expect(order.indexOf('fast')).toBeGreaterThanOrEqual(0)
    expect(order.indexOf('slow')).toBeGreaterThan(order.indexOf('fast'))

    // 4. 畫面仍是 A，B 沒出現
    await expect(names).toHaveText([FAST_Q])
    await expect(page.getByText(SLOW_Q, { exact: true })).toHaveCount(0)
  }),
    test('current slow search response is still rendered', async ({ page }) => {
      const SLOW_Q = 'E2E Widget B'

      const isProductList = (url: URL, q: string) =>
        url.pathname === '/api/products' && url.searchParams.get('q') === q

      await page.route(
        (url) => isProductList(url, SLOW_Q),
        async (route) => {
          await new Promise((r) => setTimeout(r, 2000))
          await route.continue()
        }
      )

      await page.goto('/')
      await expect(page.locator('.product-name').first()).toBeVisible()

      const search = page.getByLabel('Search products')
      const slowDone = page.waitForResponse((res) =>
        isProductList(new URL(res.url()), SLOW_Q)
      )

      await search.fill(SLOW_Q)
      await search.press('Enter')

      // 等待中：骨架卡出現，B 還沒來
      await expect(page.locator('.skeleton-card').first()).toBeVisible()
      await expect(page.locator('.product-name')).toHaveCount(0)

      await slowDone

      // 回來後：只剩 B，骨架消失
      await expect(page.locator('.product-name')).toHaveText([SLOW_Q])
      await expect(page.locator('.skeleton-card')).toHaveCount(0)
    }))
})
