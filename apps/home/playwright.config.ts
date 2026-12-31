import { defineConfig, devices } from '@playwright/test'
import { SITE_PORT } from './e2e/support/port.ts'

export default defineConfig({
  testDir: './e2e',
  testMatch: '*.spec.ts',
  outputDir: 'test-results',
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  globalSetup: './e2e/support/global-setup.ts',
  // 每个 worker 在固定端口起一个假站点
  workers: 1,
  use: {
    baseURL: 'https://curryxu.com',
    ignoreHTTPSErrors: true,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // 正式域名全部指到本机，任何请求都出不了本机
        launchOptions: {
          args: [`--host-resolver-rules=MAP * 127.0.0.1:${SITE_PORT}`, '--no-proxy-server'],
        },
      },
    },
    // 只跑焦点与文章相关的用例：WebKit 对 :focus-visible 的判断与 Chromium 不同，手机读者多用 Safari
    {
      name: 'webkit',
      testMatch: ['social-focus.spec.ts', 'posts.spec.ts'],
      use: { ...devices['Desktop Safari'] },
    },
  ],
})
