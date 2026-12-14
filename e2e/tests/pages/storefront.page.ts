import { expect, type Page } from '@playwright/test'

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
}
