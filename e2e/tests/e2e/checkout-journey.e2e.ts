import { test, expect } from 'e2e'

test.describe(
  'Checkout journey',
  { session: 'shopper', tags: ['checkout', 'agentic', 'replay'] },
  () => {
    test('from storefront to a paid order', async ({ app, agent, screen }) => {
      await app.open('/')

      await agent.act(
        'Search for {productName}, verify its listed price is {expectedPrice}, add it to the cart, open the cart, proceed to checkout, and complete payment.',
        {
          maxSteps: 10,
          maxModelCalls: 10,
          params: {
            productName: 'E2E Widget A',
            expectedPrice: '$10.00'
          }
        }
      )

      await expect(
        screen.getByRole('heading', { name: 'Payment complete' })
      ).toBeVisible()
    })
  }
)
