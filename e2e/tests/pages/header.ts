import { expect, type Locator, type Page } from '@playwright/test'

// 全站 header(component object,不是一個 page)。
export class Header {
  constructor(private readonly page: Page) {}

  // 為什麼用 aria-label 不用 getByRole('link', { name: 'Cart' }):
  // footer 也有一個文字連結叫 Cart → 會撞兩個 → strict mode 爆炸;
  // aria-label="Cart" 只有 header 那顆有 → 精準。
  cartLink(): Locator {
    return this.page.locator('a[aria-label="Cart"]')
  }

  async openCart(): Promise<void> {
    await this.cartLink().click()
  }

  async expectSignedIn(): Promise<void> {
    await expect(this.accountMenu()).toBeVisible()
  }

  async expectSignedOut(): Promise<void> {
    await expect(this.accountMenu()).toBeHidden()
  }

  // handleLogout 有 window.confirm —— Playwright 預設 dismiss(= 取消登出),
  // 必須先掛 accept,否則登出永遠靜默失敗。
  async signOut(): Promise<void> {
    await this.page.goto('/')
    this.page.once('dialog', (dialog) => dialog.accept())

    await this.accountMenu().click()
    await this.page.getByRole('menuitem', { name: 'Sign out' }).click()
    await this.expectSignedOut()
  }

  // 通知鈴鐺的未讀數;badge 不可見 = 0(未讀歸零後 badge 會消失),不是錯誤。
  async unreadCount(): Promise<number> {
    const bell = this.page.getByRole('button', { name: 'Notifications' })
    const badge = bell.locator('.bell-badge')
    return (await badge.isVisible()) ? parseInt(await badge.innerText()) : 0
  }

  private accountMenu(): Locator {
    return this.page.getByRole('button', { name: 'Account menu' })
  }
}
