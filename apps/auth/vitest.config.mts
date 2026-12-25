import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    exclude: [
      'node_modules/**',
      'dist/**',
      'coverage/**',
      '.worktrees/**',
      '.superpowers/**',
      '.sdd/**',
      '.claude/**',
      '.agents/**',
    ],
    globalSetup: ['./test/integration/global-setup.ts'],
    // 首次运行要拉 PostgreSQL 镜像，默认的 10 秒不够
    hookTimeout: 60_000,
  },
})
