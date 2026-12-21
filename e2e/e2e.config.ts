import type { E2EConfig } from 'e2e'
import { web } from '@e2e-dev/web'
import { createGoogleGenerativeAI } from '@ai-sdk/google'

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
  retries: process.env.CI ? 2 : 0,
  trace: 'retain-on-failure',
  agents: {
    default: {
      model: google(process.env.E2E_MODEL ?? 'gemini-helium'),
      providerOptions: {
        google: {
          thinkingConfig: {
            thinkingLevel: 'low'
          }
        }
      },
      system: 'You are a thorough QA agent. Verify every outcome.'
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
