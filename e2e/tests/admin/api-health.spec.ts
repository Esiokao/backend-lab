import { test, expect } from '@playwright/test'

test.describe('F6: API Health monitoring (L1)', () => {
  test('admin views liveness/readiness status and triggers refresh', async ({
    page
  }) => {
    await page.goto('/app/api-health')

    await expect(
      page.getByRole('heading', { name: 'API Health' })
    ).toBeVisible()

    const statusRegion = page.getByRole('region', { name: 'API status' })
    await expect(statusRegion.getByText('Liveness')).toBeVisible()
    await expect(statusRegion.getByText('Readiness')).toBeVisible()
    await expect(statusRegion.getByText('Operational').first()).toBeVisible()

    const healthRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/health') && res.request().method() === 'GET'
    )
    const readyRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/ready') && res.request().method() === 'GET'
    )

    await page.getByRole('button', { name: 'Refresh' }).click()
    expect((await healthRes).status()).toBe(200)
    expect((await readyRes).status()).toBe(200)
  })
})
