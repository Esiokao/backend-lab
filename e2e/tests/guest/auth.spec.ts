import { test } from '@playwright/test'

import { uniqueEmail } from '../helpers'
import { Header } from '../pages/header'
import { LoginPage } from '../pages/login.page'

// 旅程 1:註冊 → 自動登入 → 登出 → 登入(含 Keep me signed in)。
// 這條是所有需要登入的旅程的地基,也鎖住 remember-me 的 UI 行為。

test.describe('Auth journey', () => {
  test('signup auto-logs in, sign out, sign back in with keep-me-signed-in', async ({
    page
  }) => {
    const loginPage = new LoginPage(page)
    const header = new Header(page)
    const email = uniqueEmail('e2e-auth')

    await loginPage.signup('E2E Auth', email)
    await header.signOut()

    await loginPage.login(email)

    // Keep me signed in:勾選後登入同樣成功(30 分鐘 vs 7 天的差別在 cookie,UI 不顯現)。
    await header.signOut()
    await loginPage.open()
    await loginPage.fillCredentials(email, 'Sup3rSecret!')
    await loginPage.checkKeepMeSignedIn()
    await loginPage.submitLogin()
    await header.expectSignedIn()
  })
})
