import { test, expect } from 'e2e'

test.describe('Checkout journey', () => {
  test('from storefront to a paid order', async ({ app, agent, screen }) => {
    const email = `e2e-shopper-${Date.now()}@e2e.example.com`
    const password = 'E2ePass!2026'

    await app.open('/')

    await agent.act(
      'Sign up with the provided email and password (or sign in if already signed in), search for "E2E Widget A", add it to the cart, open the cart, proceed to checkout, and complete payment.',
      {
        params: {
          email,
          password,
          productName: 'E2E Widget A',
          expectedPrice: '$10.00'
        }
      }
    )

    await expect(
      screen.getByRole('heading', { name: 'Payment complete' })
    ).toBeVisible()
  })
})
