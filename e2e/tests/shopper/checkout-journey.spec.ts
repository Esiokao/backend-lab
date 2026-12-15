import { expect } from '@playwright/test'

import { CartPage } from '../pages/cart.page'
import { CheckoutPage } from '../pages/checkout.page'
import { Header } from '../pages/header'
import { StorefrontPage } from '../pages/storefront.page'
import { test } from '../../fixtures/auth'

test.describe('Checkout journey', () => {
  test('from storefront to a paid order', async ({ freshShopperPage }) => {
    const store = new StorefrontPage(freshShopperPage)
    const header = new Header(freshShopperPage)
    const cart = new CartPage(freshShopperPage)
    const checkout = new CheckoutPage(freshShopperPage)
    const productName = 'E2E Widget A'
    const prodPrice = '$10.00'

    // ── ① 店面:加 E2E Widget A($10.00——種子契約,金額斷言需要確定價格)──
    await store.goto()
    await store.search(productName)
    await store.addToCart(productName)

    // ── ③ 結帳頁:驗金額 + 按 Pay ──
    await header.openCart()
    await expect(freshShopperPage).toHaveURL(/\/cart$/)

    await cart.expectTotal(prodPrice)

    await cart.checkout()

    await expect(freshShopperPage).toHaveURL(/\/checkout/)
    await checkout.expectPayVisible()
    await checkout.pay()

    // ── ④ 結果頁:三個終點證據之一 ──
    await expect(freshShopperPage).toHaveURL(/checkout\/result\?.+/)
    await checkout.expectComplete(prodPrice)

    const orderId = checkout.orderId()

    // ── ⑤ 購物車清空 ──
    await header.openCart()
    await cart.expectEmpty()

    // ── ⑥ 訂單列表:badge = paid ──
    await freshShopperPage.goto('/app/orders')
    const row = freshShopperPage.locator('tr', {
      has: freshShopperPage.getByText(`#${orderId}`)
    })
    await expect(row.locator('.status-badge')).toHaveText('paid')
  })
})
