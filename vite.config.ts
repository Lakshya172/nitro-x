import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/nitro-x/',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 600 },
  test: { include: ['tests/unit/**/*.test.ts'] },
})
