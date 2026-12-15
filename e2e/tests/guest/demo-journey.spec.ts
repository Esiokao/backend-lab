import { expect, test } from '@playwright/test'

import { LoginPage } from '../pages/login.page'

// demo 探索旅程:免帳密一鍵進入唯讀 admin workspace。
// 驗證矩陣:demo 按鈕 → admin 頁可看 → 寫入被後端 403 擋下(唯讀 session)。

test.describe('demo journey (view-only admin)', () => {
  test('demo button enters admin workspace without credentials', async ({
    page
  }) => {
    const loginPage = new LoginPage(page)

    await loginPage.open()
    await loginPage.exploreDemo()

    await expect(
      page.getByRole('heading', { name: 'Order Management' })
    ).toBeVisible()

    // demo 帳號身分可見(header 帳戶區)。
    await expect(page.getByText('Demo Viewer').first()).toBeVisible()
  })

  test('demo session is read-only: backend rejects mutations with 403', async ({
    page
  }) => {
    const loginPage = new LoginPage(page)

    await loginPage.open()
    await loginPage.exploreDemo()

    // 走頁面 context 的 cookie 打寫入 API——後端 require_admin 必須擋。
    const response = await page.request.patch('/api/products/1', {
      data: { price: '999.00' }
    })
    expect(response.status()).toBe(403)
  })

  test('demo session survives reload (state lives server-side)', async ({
    page
  }) => {
    const loginPage = new LoginPage(page)

    await loginPage.open()
    await loginPage.exploreDemo()

    await page.reload()
    await expect(
      page.getByRole('heading', { name: 'Order Management' })
    ).toBeVisible()
    await expect(page.getByText('Demo Viewer').first()).toBeVisible()
  })
})
