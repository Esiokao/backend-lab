import { expect, type Locator, type Page } from '@playwright/test'

// Shopper 訂單列表(/app/orders)。
export class OrdersPage {
  constructor(private readonly page: Page) {}

  async open(): Promise<void> {
    await this.page.goto('/app/orders')
  }

  // 訂單列:含「#訂單id」文字的那一列。
  row(orderId: number | string): Locator {
    return this.page.locator('tr', { has: this.page.getByText(`#${orderId}`) })
  }

  async waitForRow(orderId: number | string, timeout?: number): Promise<void> {
    await expect(this.row(orderId)).toBeVisible(
      timeout ? { timeout } : undefined
    )
  }

  async expectStatus(orderId: number | string, status: string): Promise<void> {
    await expect(this.row(orderId).locator('.status-badge')).toHaveText(status)
  }

  // 取消訂單:handleCancel 有 window.confirm —— 必須先掛 accept 再點擊,
  // 否則 Playwright 預設 dismiss(= 取消取消),斷言永遠不會變 cancelled。
  async cancel(orderId: number | string): Promise<void> {
    this.page.once('dialog', (dialog) => dialog.accept())
    await this.row(orderId).getByLabel(`Cancel order ${orderId}`).click()
  }

  async expectCancelVisible(orderId: number | string): Promise<void> {
    await expect(
      this.row(orderId).getByLabel(`Cancel order ${orderId}`)
    ).toBeVisible()
  }

  // 取消成功後按鈕消失(不可逆操作沒有第二次)。
  async expectCancelHidden(orderId: number | string): Promise<void> {
    await expect(
      this.row(orderId).getByLabel(`Cancel order ${orderId}`)
    ).toBeHidden()
  }
}
