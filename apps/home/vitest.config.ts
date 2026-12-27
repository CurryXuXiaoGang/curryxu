import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  // 与 vite.config.ts 一致：小图片不内联成 data:
  build: { assetsInlineLimit: 0 },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'edge/**/*.test.ts', 'e2e/support/**/*.test.ts'],
    exclude: [
      'node_modules/**',
      'dist/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      '.worktrees/**',
      '.superpowers/**',
      '.sdd/**',
      '.claude/**',
      '.agents/**',
    ],
  },
})
