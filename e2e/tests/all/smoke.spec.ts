// tests/smoke.spec.ts
import { test } from '@playwright/test'

import { StorefrontPage } from '../pages/storefront.page'

test.describe('Smoke', () => {
  test('storefront loads', async ({ page }) => {
    const storefront = new StorefrontPage(page)

    await storefront.goto()
    await storefront.expectLoaded()
  })
})
