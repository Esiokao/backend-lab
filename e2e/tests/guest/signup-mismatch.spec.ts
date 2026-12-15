import { expect, test } from '@playwright/test'

import { PASSWORD, uniqueEmail } from '../helpers'
import { LoginPage } from '../pages/login.page'

test.describe('Signup with mismatched passwords', () => {
  test('shows an error when the password and confirm password do not match', async ({
    page
  }) => {
    const loginPage = new LoginPage(page)
    const email = uniqueEmail('mismatch')

    await loginPage.open()
    await loginPage.openSignupForm()
    await loginPage.fillName('E2E Dup')
    await loginPage.fillEmail(email)
    await loginPage.fillPassword(PASSWORD)
    await loginPage.fillConfirmPassword('wrong-password')
    await loginPage.submitSignup()

    await expect(
      page.getByText('Passwords do not match.', { exact: true })
    ).toBeVisible()
  })
})
