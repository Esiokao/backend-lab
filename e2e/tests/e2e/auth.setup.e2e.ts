import { test } from '@e2e-dev/web'
import { expect, secrets } from 'e2e'

// 確定性 0-token 前置登入：把重複填註冊表單從 LLM 移出，
// 同時供 checkout-journey 與 `e2e explore --session shopper` 重用。
test.setup(
  'authenticate as shopper',
  { sessions: ['shopper'] },
  async ({ app, screen, session }) => {
    const email = `e2e-shopper-${Date.now()}@e2e.example.com`

    await app.open('/login')
    await screen.getByRole('button', 'Sign up').tap()
    await screen.getByLabel('Name').fill('E2E Shopper')
    await screen.getByLabel('Email').fill(email)
    await screen.getByLabel('Password').fill(secrets.get('shopperPassword'))
    await screen
      .getByLabel('Confirm password')
      .fill(secrets.get('shopperPassword'))
    await screen.getByRole('button', 'Create account').tap()

    await expect(screen.getByRole('button', 'Account menu')).toBeVisible()
    await session.save('shopper')
  }
)
