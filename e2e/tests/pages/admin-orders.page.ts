import { expect, type Locator, type Page } from '@playwright/test'

// Admin 後台訂單管理(/admin/orders)。
export class AdminOrdersPage {
  constructor(private readonly page: Page) {}

  async open(): Promise<void> {
    await this.page.goto('/admin/orders')
  }

  async expectLoaded(): Promise<void> {
    await expect(
      this.page.getByRole('heading', { name: 'Order Management' })
    ).toBeVisible()
  }

  // input 有 @change="applyFilters":文字框的 change 在 blur 時才發,
  // fill 後要 blur 才會觸發列表刷新。
  async filterByUserId(userId: number): Promise<void> {
    const filter = this.page.getByLabel('Filter by user ID')
    await filter.fill(String(userId))
    await filter.blur()
  }

  row(orderId: number | string): Locator {
    return this.page.locator('tr', { has: this.page.getByText(`#${orderId}`) })
  }

  async waitForRow(orderId: number | string, timeout?: number): Promise<void> {
    await expect(this.row(orderId)).toBeVisible(
      timeout ? { timeout } : undefined
    )
  }

  // 推進狀態機(unpaid → paid → cancelled,合法轉移見後端 ALLOWED_TRANSITIONS)。
  async setStatus(orderId: number | string, status: string): Promise<void> {
    await this.row(orderId)
      .getByLabel(`Change status for order ${orderId}`)
      .selectOption(status)
  }

  async expectStatus(orderId: number | string, status: string): Promise<void> {
    await expect(this.row(orderId).locator('.status-badge')).toHaveText(status)
  }
}
