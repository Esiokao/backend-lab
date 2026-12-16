import { test, expect } from '@playwright/test'
import { clearRateLimit, PASSWORD, uniqueEmail } from '../helpers'

test.describe('F7: password change revokes all sessions', () => {
  test('changing password invalidates another active session', async ({
    browser
  }) => {
    clearRateLimit()
    const email = uniqueEmail('f7-pwd')

    const contextA = await browser.newContext({
      storageState: { cookies: [], origins: [] }
    })
    const contextB = await browser.newContext({
      storageState: { cookies: [], origins: [] }
    })
    const pageA = await contextA.newPage()
    const pageB = await contextB.newPage()

    try {
      // 建立獨立測試帳號，並分別在兩個 context 登入取得兩組獨立 session
      const signup = await pageA.request.post('/api/users', {
        data: { name: 'F7 Tester', email, password: PASSWORD }
      })
      expect(signup.status()).toBe(200)

      const loginA = await pageA.request.post('/api/login', {
        data: { email, password: PASSWORD }
      })
      expect(loginA.status()).toBe(200)

      // 避免並行跑其他測試時累積踩到 5/60s 登入限流
      clearRateLimit()
      const loginB = await pageB.request.post('/api/login', {
        data: { email, password: PASSWORD }
      })
      expect(loginB.status()).toBe(200)

      // 確認分頁 B 的 session 有效
      await pageB.goto('/app/account')
      await expect(
        pageB.getByRole('heading', { name: 'My account' })
      ).toBeVisible()

      // 分頁 A 修改密碼並等待後端回應 200
      await pageA.goto('/app/account/edit')
      const patchRes = pageA.waitForResponse(
        (res) =>
          res.url().includes('/api/users/') &&
          res.request().method() === 'PATCH'
      )
      await pageA
        .getByLabel('New password', { exact: true })
        .fill('NewSup3rSecret!')
      await pageA
        .getByLabel('Confirm new password', { exact: true })
        .fill('NewSup3rSecret!')
      await pageA.getByRole('button', { name: 'Change password' }).click()
      expect((await patchRes).status()).toBe(200)

      // 分頁 A 改完密碼後本身也應被登出並導回登入頁
      await expect(pageA).toHaveURL(/\/login/)

      // 分頁 B 重整後必須因 session 被撤銷而導回登入頁，且後端 API 必回 401
      await pageB.reload()
      await expect(pageB).toHaveURL(/\/login/)
      const meRes = await pageB.request.get('/api/users/me')
      expect(meRes.status()).toBe(401)
    } finally {
      await contextA.close()
      await contextB.close()
    }
  })
})
