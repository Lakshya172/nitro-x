import { resolve } from 'node:path'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('.playwright')
await import('@playwright/test/cli')
