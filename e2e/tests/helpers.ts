import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { APIRequestContext } from '@playwright/test'

// repo 根目錄(本檔在 e2e/tests/):compose.yaml 在這一層。
// 相對 cwd 會隨「從哪裡呼叫 playwright」而變——從 repo 根跑時 cwd:'..' 指向
// C:\Projects,compose.yaml 找不到,限流清不掉且不報錯 → flaky 回歸。
// 錨定檔案自己的位置(同 auth.setup.ts 的慣例),從哪裡跑都正確。
const ROOT = fileURLToPath(new URL('../../', import.meta.url))

// 每條測試的資料獨立:email 帶隨機後綴,避免測試間互相污染。
export function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}@e2e.example.com`
}

const PASSWORD = 'Sup3rSecret!'

// UI 流程(註冊/登入/登出)在 pages/login.page.ts 與 pages/header.ts 的
// page object 裡——本檔只留「不是頁面」的東西:資料造檔與環境操作。

// 登入限流是 5 次/60 秒(per IP)— E2E 從同一個 localhost 連發,一定撞牆。
// 每次走 UI 登入前清掉 rate_limit keys(跟 pytest conftest 的做法同概念)。
export function clearRateLimit(): void {
  const out = execSync(
    'docker compose exec -T redis redis-cli --scan --pattern "rate_limit:*"',
    { cwd: ROOT, stdio: 'pipe' }
  )
    .toString()
    .trim()
    .split('\n')
    .filter(Boolean)

  if (out.length > 0) {
    execSync(`docker compose exec -T redis redis-cli DEL ${out.join(' ')}`, {
      cwd: ROOT,
      stdio: 'pipe'
    })
  }
}

// 註冊 + 登入一個全新 shopper;任何一步非 200 立刻炸——
export async function provisionShopper(api: APIRequestContext): Promise<void> {
  clearRateLimit() // 並行測試共用 IP——不清的話 login 配額(5/min)被前面測試吃光
  const email = uniqueEmail('fresh-shopper')
  const signup = await api.post('/api/users', {
    data: { name: 'E2E Shopper', email, password: PASSWORD }
  })
  if (signup.status() !== 200) {
    throw new Error(`signup failed: ${signup.status()} ${await signup.text()}`)
  }
  const login = await api.post('/api/login', {
    data: { email, password: PASSWORD }
  })
  if (login.status() !== 200) {
    throw new Error(`login failed: ${login.status()} ${await login.text()}`)
  }
}

export { PASSWORD }
