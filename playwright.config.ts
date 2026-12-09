import { defineConfig } from '@playwright/test'

export default defineConfig({
  webServer: {
    command: 'npm run build && npm run preview',
    port: 4173,
    env: { PUBLIC_API_BASE_URL: 'http://localhost:39187' },
  },
  testDir: 'e2e',
})
