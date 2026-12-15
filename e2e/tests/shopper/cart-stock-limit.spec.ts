import { expect } from '@playwright/test'

import { test } from '../../fixtures/auth'

test.describe('Cart stock limit journey', () => {
  test('changing quantity over stock shows an error and keeps the original value', async ({
    freshShopperPage
  }) => {
    const productName = 'E2E Widget A'
    // ── ① 造資料：用 freshShopperPage.request 直接加商品進購物車（快，UI 留給被測行為）──
    const products = await (
      await freshShopperPage.request.get(`/api/products?q=${productName}`)
    ).json()
    const productId = products[0].id
    await freshShopperPage.request.post('/api/cart/items', {
      data: { product_id: productId, quantity: 1 }
    })

    // ── ② 動作：開購物車頁，把數量改成 99 ──
    await freshShopperPage.goto('/cart')

    //   候選：freshShopperPage.getByLabel('???') 或 freshShopperPage.getByRole('spinbutton', { name: '???' })
    const row = freshShopperPage.locator('tr', {
      has: freshShopperPage.getByText(productName)
    })
    const quantityInput = row.getByRole('spinbutton', {
      name: `${productName} quantity`
    })
    await quantityInput.fill('99')
    await quantityInput.press('Enter')
    // ── ③ 驗證 ──
    // postive assertion
    const toastReg = new RegExp(`Only \\d+ of "${productName}" in stock\\.`)
    await expect(freshShopperPage.getByText(toastReg)).toBeVisible()
    // negative assertion
    await freshShopperPage.reload()
    await expect(quantityInput).toHaveValue('1')
  })

  test('quantity typed while the page is still settling is not lost', async ({
    freshShopperPage
  }) => {
    // 確定性重現 2026-11-30 的 race:followed 快區的回應落在 fill 與 Enter
    // 之間,會觸發 re-render。修復前輸入框的值被重設回 store 值,
    // Enter 讀到舊值 → no-op、toast 不出現;修復後輸入值由本地 draft 持有。
    const productName = 'E2E Widget A'
    const products = await (
      await freshShopperPage.request.get(`/api/products?q=${productName}`)
    ).json()
    const productId = products[0].id
    await freshShopperPage.request.post('/api/cart/items', {
      data: { product_id: productId, quantity: 1 }
    })

    // 拖慢 followed 回應,強制它落在 fill 與 Enter 之間
    await freshShopperPage.route('**/api/products/followed*', async (route) => {
      await new Promise((r) => setTimeout(r, 800))
      await route.continue()
    })

    await freshShopperPage.goto('/cart')
    const followedDone = freshShopperPage.waitForResponse(
      '**/api/products/followed*'
    )

    const row = freshShopperPage.locator('tr', {
      has: freshShopperPage.getByText(productName)
    })
    const quantityInput = row.getByRole('spinbutton', {
      name: `${productName} quantity`
    })

    await quantityInput.fill('99')
    await followedDone // ← 回應在此落地(fill 與 Enter 之間)
    await quantityInput.press('Enter')

    // 修復後:即使回應落地觸發 re-render,輸入值(draft 99)不丢,更新照送
    const toastReg = new RegExp(`Only \\d+ of "${productName}" in stock\\.`)
    await expect(freshShopperPage.getByText(toastReg)).toBeVisible()
  })
})
