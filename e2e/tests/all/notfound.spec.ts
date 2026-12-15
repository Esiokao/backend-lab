import { expect, test } from '@playwright/test'

import { NotFoundPage } from '../pages/not-found.page'

// 旅程 3:未知路徑 → 404 頁(catch-all → NotFoundView)。

test.describe('NotFound', () => {
  test('unknown route shows the 404 page with a way home', async ({ page }) => {
    const notFound = new NotFoundPage(page)

    await page.goto('/definitely-not-a-real-page')

    await notFound.expectLoaded()

    // 出口存在:回店面。
    await notFound.backToStorefront()
    await expect(page).toHaveURL(/\/$/)
  })
})
