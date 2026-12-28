import { defineConfig } from '@playwright/test'

export default defineConfig({
  webServer: {
    command: 'npm run build && npm run preview -- --port 4283 --strictPort',
    // Not the default 4173: the website's tests use it, and both suites may run at the same time.
    port: 4283,
    env: { PUBLIC_API_BASE_URL: 'http://localhost:39187' },
  },
  testDir: 'e2e',
})
