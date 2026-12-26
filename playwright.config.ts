import { defineConfig } from '@playwright/test'
const baseURL = 'http://127.0.0.1:4173/nitro-x/'
export default defineConfig({
  testDir: 'tests/browser',
  workers: 1,
  timeout: 60000,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: baseURL,
  },
})
