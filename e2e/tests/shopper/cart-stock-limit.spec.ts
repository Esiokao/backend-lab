import { expect } from '@playwright/test'

import { CartPage } from '../pages/cart.page'
import { test } from '../../fixtures/auth'

test.describe('Cart stock limit journey', () => {
  test('changing quantity over stock shows an error and keeps the original value', async ({
    freshShopperPage
  }) => {
    const cart = new CartPage(freshShopperPage)
    const productName = 'E2E Widget A'

    // ── ① 造資料:用 freshShopperPage.request 直接加商品進購物車(快,UI 留給被測行為)──
    const products = await (
      await freshShopperPage.request.get(`/api/products?q=${productName}`)
    ).json()
    const productId = products[0].id
    await freshShopperPage.request.post('/api/cart/items', {
      data: { product_id: productId, quantity: 1 }
    })

    // ── ② 動作:開購物車頁,把數量改成 99 ──
    await cart.open()
    // 等網路塵埃落定再編輯:followed 快區的回應會觸發 re-render,把輸入框
    // 重設回 store 值(CartView onQtyCommit 的還原邏輯)——若在 re-render
    // 前填值,Enter 讀到的是被重設的 1,更新變 no-op、toast 不出現(race)。
    await freshShopperPage.waitForLoadState('networkidle')
    await cart.setQuantity(productName, '99')

    // ── ③ 驗證 ──
    // positive assertion
    await cart.expectStockError(productName)
    // negative assertion
    await freshShopperPage.reload()
    await expect(cart.quantityInput(productName)).toHaveValue('1')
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
