import { expect, type Locator, type Page } from '@playwright/test'

// 購物車頁(/cart)。
export class CartPage {
  constructor(private readonly page: Page) {}

  async open(): Promise<void> {
    await this.page.goto('/cart')
  }

  row(productName: string): Locator {
    return this.page.locator('tr', { has: this.page.getByText(productName) })
  }

  // 數量輸入框的 accessible name 綁商品名(「E2E Widget A quantity」)。
  quantityInput(productName: string): Locator {
    return this.row(productName).getByRole('spinbutton', {
      name: `${productName} quantity`
    })
  }

  // 改數量:input 有 Enter 送出,fill 後要按 Enter。
  async setQuantity(productName: string, quantity: string): Promise<void> {
    const input = this.quantityInput(productName)
    await input.fill(quantity)
    await input.press('Enter')
  }

  async expectTotal(total: string): Promise<void> {
    await expect(this.page.locator('.cart-total')).toHaveText(total)
  }

  // 點 Checkout(N) 按鈕進結帳頁。
  async checkout(): Promise<void> {
    await this.page.getByRole('button', { name: /Checkout \(\d+\)/i }).click()
  }

  async expectEmpty(): Promise<void> {
    await expect(this.page.getByText('Your cart is empty')).toBeVisible()
  }

  // 庫存不足的錯誤 toast:「Only N of "商品名" in stock.」
  async expectStockError(productName: string): Promise<void> {
    const toastReg = new RegExp(`Only \\d+ of "${productName}" in stock\\.`)
    await expect(this.page.getByText(toastReg)).toBeVisible()
  }
}
