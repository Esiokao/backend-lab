import { expect, type Locator, type Page } from '@playwright/test'

// 店面(商品列表)。
export class StorefrontPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto('/')
  }

  async expectLoaded(): Promise<void> {
    await expect(
      this.page.getByRole('heading', { name: 'Store' })
    ).toBeVisible()
  }

  // 搜尋:@change 在 blur 觸發,fill 後按 Enter(@keydown.enter)更直接。
  async search(term: string): Promise<void> {
    const search = this.page.getByLabel('Search products')
    await search.fill(term)
    await search.press('Enter')
  }

  async sortBy(option: 'price_asc' | 'price_desc'): Promise<void> {
    await this.page.getByLabel('Sort products').selectOption(option)
  }

  // 「class 是 product-card、而且卡片『內部』有一顆 Add to cart 按鈕」的第一張卡。
  // has 的作用:缺貨卡(E2E Widget B)的按鈕是 notify me,不含 Add to cart
  //   → 自動被排除,永遠只會選到有庫存的卡。
  firstAvailableCard(): Locator {
    return this.page
      .locator('.product-card', {
        has: this.page.getByRole('button', { name: 'Add to cart' })
      })
      .first()
  }

  // 指定商品名的卡片。
  card(name: string): Locator {
    return this.page.locator('.product-card', { hasText: name })
  }

  // 列表上的商品名(搜尋/排序結果斷言用)。
  productNames(): Locator {
    return this.page.locator('.product-name')
  }

  // 加到購物車;不給 name 就加第一張有庫存的卡(任何在庫商品都符合旅程目的)。
  async addToCart(name?: string): Promise<void> {
    const card = name ? this.card(name) : this.firstAvailableCard()
    await card.getByRole('button', { name: 'Add to cart' }).click()
  }
}
