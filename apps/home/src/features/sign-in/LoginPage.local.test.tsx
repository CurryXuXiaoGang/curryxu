import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../lib/i18n'
import { navigate } from '../../lib/navigate'
import { LoginPage } from '.'

// 与 .env.development 一样的三个本机地址
vi.mock('../../lib/config/origins', () => ({
  origins: {
    home: 'http://localhost:5174',
    secretary: 'http://localhost:5173',
    blog: 'http://localhost:3001',
  },
}))

let replace: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  sessionStorage.clear()
  replace = vi.spyOn(navigate, 'replace').mockImplementation(() => {})
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof globalThis.fetch>((url) => {
      const status = String(url).endsWith('/session') ? 'anonymous' : 'active'
      return Promise.resolve(new Response(JSON.stringify({ status })))
    }),
  )
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('登录后的去向 / 本机联调时的地址', () => {
  it.each([
    ['http://localhost:5173/tasks', 'http://localhost:5173/tasks'],
    // 不在三个地址里：回本站主页，在 5174 上打开就是 http://localhost:5174/
    ['http://localhost:5175/', '/'],
  ])('next=%s 登录后去 %s', async (next, expected) => {
    render(
      <MemoryRouter initialEntries={[`/login?next=${encodeURIComponent(next)}`]}>
        <I18nProvider>
          <LoginPage />
        </I18nProvider>
      </MemoryRouter>,
    )
    await userEvent.type(await screen.findByLabelText('邮箱'), 'alice@example.com')
    await userEvent.type(screen.getByLabelText('密码'), 'abc12345')
    await userEvent.click(screen.getByRole('button', { name: '登录' }))

    await waitFor(() => expect(replace.mock.calls).toEqual([[expected]]))
  })
})
