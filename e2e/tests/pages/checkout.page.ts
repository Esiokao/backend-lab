import { expect, type Page } from '@playwright/test'

// 結帳頁(/checkout)與結果頁(/checkout/result?...)。
export class CheckoutPage {
  constructor(private readonly page: Page) {}

  async expectPayVisible(): Promise<void> {
    await expect(this.page.getByRole('button', { name: 'Pay $' })).toBeVisible()
  }

  async pay(): Promise<void> {
    await this.page.getByRole('button', { name: 'Pay $' }).click()
  }

  // 結果頁三個終點證據之二:Payment complete 標題 + hero 顯示金額。
  // (第三個是 URL,留給 spec 斷言——/checkout/result?.+ 是頁面導航契約。)
  // getByRole('status') 會撞到還沒消失的 toast(它也是 role=status)——
  // 所以 scope 到結果頁自己的 .result-hero 容器。
  async expectComplete(total: string): Promise<void> {
    await expect(
      this.page.getByRole('heading', { name: 'Payment complete' })
    ).toBeVisible()
    await expect(this.page.locator('.result-hero')).toContainText(total)
  }

  // 結果頁 URL query 裡的訂單 id(?order=...)。
  orderId(): string | null {
    return new URL(this.page.url()).searchParams.get('order')
  }
}
