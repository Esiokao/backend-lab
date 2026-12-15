import { expect, type Page } from '@playwright/test'

// 404 頁(catch-all → NotFoundView)。
export class NotFoundPage {
  constructor(private readonly page: Page) {}

  async expectLoaded(): Promise<void> {
    await expect(
      this.page.getByRole('heading', { name: 'Page not found' })
    ).toBeVisible()
  }

  // 出口存在:回店面(header/footer 都有同名連結,取第一個)。
  async backToStorefront(): Promise<void> {
    await this.page
      .getByRole('link', { name: 'Back to storefront' })
      .first()
      .click()
  }
}
