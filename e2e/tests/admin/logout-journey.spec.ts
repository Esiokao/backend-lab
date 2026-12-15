import { expect } from '@playwright/test'

import { Header } from '../pages/header'
import { test } from '../../fixtures/auth'

test.describe('Shopper Signout journey', () => {
  test('Signout via UI', async ({ freshShopperPage: page }) => {
    const header = new Header(page)

    // new shopper ctx to prevent infect the shopper.json's login state
    await header.signOut()

    // guard assertion
    await page.goto('/app/orders')
    await expect(page).toHaveURL(/\/login\?redirect=/)
  })
})
