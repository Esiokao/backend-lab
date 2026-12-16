import { expect, type Locator, type Page } from '@playwright/test'

// PayOrderModal（/app/orders 付款彈窗與訂單列 Pay 按鈕）。
export class PayOrderModalPage {
  constructor(private readonly page: Page) {}

  payButton(orderId: number | string): Locator {
    return this.page
      .locator('tr', { has: this.page.getByText(`#${orderId}`) })
      .getByRole('link', { name: `Pay order ${orderId}` })
  }

  dialog(orderId: number | string): Locator {
    return this.page.getByRole('dialog', { name: `Pay order #${orderId}` })
  }

  submitButton(orderId: number | string): Locator {
    return this.dialog(orderId).getByRole('button', {
      name: /^Pay \$/i
    })
  }

  errorMessage(orderId: number | string): Locator {
    return this.dialog(orderId).locator('.login-error')
  }

  async openFromOrderRow(orderId: number | string): Promise<void> {
    await this.payButton(orderId).click()
    await expect(this.dialog(orderId)).toBeVisible()
  }

  async submit(orderId: number | string): Promise<void> {
    await this.submitButton(orderId).click()
  }
}
