import path from 'node:path'
import devtoolsJson from 'vite-plugin-devtools-json'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'
import { playwright } from '@vitest/browser-playwright'
import { sveltekit } from '@sveltejs/kit/vite'

const svelteRemixiconResolver = {
  name: 'svelte-remixicon-subpath-resolver',
  resolveId(id: string) {
    const match = id.match(/^svelte-remixicon\/(\w+\.svelte)$/)
    if (match) {
      return path.resolve(`./node_modules/svelte-remixicon/dist/icons/${match[1]}`)
    }
  },
}

export default defineConfig({
  plugins: [svelteRemixiconResolver, tailwindcss(), sveltekit(), devtoolsJson()],

  // Playwright MCP writes screenshots and snapshots here during visual checks; watching them would
  // reload the dev server.
  server: {
    watch: { ignored: ['**/.playwright-mcp/**'] },
  },

  test: {
    expect: { requireAssertions: true },

    projects: [
      {
        extends: './vite.config.ts',

        test: {
          name: 'client',

          browser: {
            enabled: true,
            provider: playwright(),
            instances: [{ browser: 'chromium', headless: true }],
            // Wide enough for the lists to be tables; tests of the cards set their own.
            viewport: { width: 1280, height: 800 },
          },

          include: ['src/**/*.svelte.{test,spec}.{js,ts}'],
          exclude: ['src/lib/server/**'],
        },
      },

      {
        extends: './vite.config.ts',

        test: {
          name: 'server',
          environment: 'node',
          include: ['src/**/*.{test,spec}.{js,ts}'],
          exclude: ['src/**/*.svelte.{test,spec}.{js,ts}'],
        },
      },
    ],
  },
})
