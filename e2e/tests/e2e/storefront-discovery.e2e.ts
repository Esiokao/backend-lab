import { test, expect } from 'e2e'
import { z } from 'zod'

const ProductCardSchema = z.object({
  productName: z.string(),
  priceText: z.string(),
  inStock: z.boolean()
})

// 展示 Runtime Agentic E2E 的差異化價值：
// 不寫死脆弱的 DOM selector，透過語意操作（agent.act）、結構化萃取（agent.extract + Zod）
// 與語意斷言（agent.assert）驗證前台探索體驗在 UI 調整時仍具韌性。
test.describe(
  'Storefront semantic discovery',
  { tags: ['storefront', 'agentic'] },
  () => {
    test('extracts searched product pricing without brittle selectors', async ({
      app,
      agent,
      screen
    }) => {
      await app.open('/')

      await agent.act('Search the storefront for {productName}.', {
        maxSteps: 6,
        maxModelCalls: 6,
        params: { productName: 'E2E Widget A' }
      })

      // 等待搜尋結果出現，同時確認上一步 agent.act 可進入 replay cache。
      await screen.getByText('E2E Widget A').waitFor()

      const extracted = await agent.extract(
        'Extract the matching product card for "E2E Widget A": its visible productName, priceText, and whether it appears inStock.',
        { schema: ProductCardSchema }
      )

      expect(extracted.productName).toContain('E2E Widget A')
      expect(extracted.priceText).toContain('$10.00')
      expect(extracted.inStock).toBe(true)
    })

    test('presents browseable storefront and clear sign-in entry for guests', async ({
      app,
      agent
    }) => {
      await app.open('/')

      await agent.assert(
        'The storefront displays at least one product with a price, offers a clear way to sign in, and shows no error banner or crash message.'
      )
    })
  }
)
