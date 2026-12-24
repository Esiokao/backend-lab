import { test, expect, secrets, unique } from 'e2e'

test.describe('Checkout journey', { tags: ['checkout', 'agentic'] }, () => {
  test('from storefront to a paid order', async ({ app, agent, screen }) => {
    const email = unique(`e2e-shopper-${Date.now()}@e2e.example.com`)

    await app.open('/')

    await agent.act(
      'Sign up with email {email} and password {password} (or sign in if already signed in), search for {productName}, verify its listed price is {expectedPrice}, add it to the cart, open the cart, proceed to checkout, and complete payment.',
      {
        maxSteps: 15,
        maxModelCalls: 15,
        params: {
          email,
          password: secrets.get('shopperPassword'),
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
