import type { E2EConfig } from 'e2e'
import { web } from '@e2e-dev/web'
import { createGoogleGenerativeAI } from '@ai-sdk/google'

import { PASSWORD } from './tests/helpers'

try {
  process.loadEnvFile('.env.e2e')
} catch {
  // .env.e2e is optional (e.g. in CI where env vars are injected directly)
}

const google = createGoogleGenerativeAI({
  apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY ?? process.env.GEMINI_API_KEY
})

export default {
  tests: ['tests/e2e/**/*.e2e.ts'],
  timeout: 90_000,
  assertionTimeout: 5_000,
  // 硬性時間上限（5 分鐘）：避免 CI 或排程因模型卡住而無限燒費。
  maxDuration: 300_000,
  // 與 AGENTS.md #1 及 playwright.config.ts 對齊：嚴禁靜默 retry-until-green，
  // 失敗即直接留證並追根因。
  retries: 0,
  trace: 'retain-on-failure',
  video: 'retain-on-failure',
  // CI 預設為 read-only；僅在 record 模式顯式傳入 E2E_CACHE_MODE=read-write 才寫入 .e2e/cache/。
  cache: process.env.E2E_CACHE_MODE === 'read-write' ? 'read-write' : undefined,
  // 測試密碼由 host 端注入並自動遮蔽，不寫死在測試檔、不送進 LLM context。
  secrets: {
    shopperPassword: () => process.env.E2E_SHOPPER_PASSWORD ?? PASSWORD
  },
  agents: {
    default: {
      model: google(process.env.E2E_MODEL ?? 'gemini-helium'),
      // 單步預算上限：把每次 agent.act 的模型呼叫與動作數鎖在可控成本區間內。
      maxSteps: 15,
      maxModelCalls: 15,
      maxInputTokens: 20_000,
      context: [
        'This is Backend Lab, a full-stack e-commerce storefront.',
        'Guests can browse products on "/" and sign up or sign in at "/login" (toggle between Sign in and Sign up tabs).',
        'Cart lives at "/app/cart", checkout at "/app/checkout", and orders at "/app/orders".',
        'Checkout uses a three-step sandbox payment flow ending on a "Payment complete" confirmation screen.'
      ].join(' '),
      providerOptions: {
        google: {
          thinkingConfig: {
            thinkingLevel: 'low'
          }
        }
      },
      system:
        'You are a thorough QA agent. Follow the goal strictly, never invent test data outside params, and stop if the app shows an unexpected server error.'
    }
  },
  targets: [
    {
      engine: web(),
      app: {
        url: process.env.E2E_BASE_URL ?? 'http://localhost:5173'
      }
    }
  ]
} satisfies E2EConfig
