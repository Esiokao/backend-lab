import { expect, type Locator, type Page } from '@playwright/test'

import { clearRateLimit, PASSWORD } from '../helpers'

// 登入/註冊頁。註冊成功後前端會自動登入(header 出現帳號選單)。
// 登入限流 5 次/60 秒(per IP)——走 UI 的 signup/login 前必須清掉
// rate_limit keys,否則整批跑時 setup/auth/store 的登入擠進同一個
// 60s 窗口就撞 429(見 helpers.clearRateLimit)。
export class LoginPage {
  constructor(private readonly page: Page) {}

  async open(): Promise<void> {
    await this.page.goto('/login')
  }

  async openSignupForm(): Promise<void> {
    await this.page.getByRole('button', { name: 'Sign up' }).click()
  }

  async fillName(name: string): Promise<void> {
    await this.page.getByLabel('Name', { exact: true }).fill(name)
  }

  async fillEmail(email: string): Promise<void> {
    await this.page.getByLabel('Email', { exact: true }).fill(email)
  }

  async fillPassword(password: string): Promise<void> {
    await this.page.getByLabel('Password', { exact: true }).fill(password)
  }

  async fillConfirmPassword(password: string): Promise<void> {
    await this.page
      .getByRole('textbox', { name: 'Confirm password', exact: true })
      .fill(password)
  }

  async submitSignup(): Promise<void> {
    await this.page.getByRole('button', { name: 'Create account' }).click()
  }

  async fillCredentials(email: string, password: string): Promise<void> {
    await this.fillEmail(email)
    await this.fillPassword(password)
  }

  async submitLogin(): Promise<void> {
    await this.page.getByRole('button', { name: 'Sign in' }).click()
  }

  // Keep me signed in:勾選後登入同樣成功(30 分鐘 vs 7 天的差別在 cookie,UI 不顯現)。
  async checkKeepMeSignedIn(): Promise<void> {
    await this.page.getByLabel(/Keep me signed in/).check()
  }

  // demo 帳號免密碼一鍵進入唯讀 admin workspace。
  async exploreDemo(): Promise<void> {
    await this.page.getByRole('button', { name: /explore demo/i }).click()
    await this.page.waitForURL(/\/admin\/orders/)
  }

  // 完整註冊流程:清限流 → 填表 → 送出 → 驗證自動登入。
  async signup(name: string, email: string): Promise<void> {
    clearRateLimit()
    await this.open()
    await this.openSignupForm()
    await this.fillName(name)
    await this.fillEmail(email)
    await this.fillPassword(PASSWORD)
    await this.fillConfirmPassword(PASSWORD)
    await this.submitSignup()
    await this.expectSignedIn()
  }

  // 完整登入流程:清限流 → 填帶密 → 送出 → 驗證登入。
  async login(email: string, password: string = PASSWORD): Promise<void> {
    clearRateLimit()
    await this.open()
    await this.fillCredentials(email, password)
    await this.submitLogin()
    await this.expectSignedIn()
  }

  // 註冊失敗的錯誤 banner(如 email 已註冊)。
  alert(): Locator {
    return this.page.getByRole('alert')
  }

  async expectSignedIn(): Promise<void> {
    await expect(this.accountMenu()).toBeVisible()
  }

  async expectSignedOut(): Promise<void> {
    await expect(this.accountMenu()).toBeHidden()
  }

  private accountMenu(): Locator {
    return this.page.getByRole('button', { name: 'Account menu' })
  }
}
