import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../lib/i18n'
import { PasswordField } from './PasswordField'

function show(error?: string) {
  render(
    <I18nProvider>
      <PasswordField
        id="password"
        label="密码"
        value="abc12345"
        onChange={vi.fn()}
        autoComplete="current-password"
        error={error}
      />
    </I18nProvider>,
  )
  return screen.getByLabelText('密码')
}

function browserLanguage(language: string) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language])
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('邮箱密码登录 / 显示密码', () => {
  it('初始隐藏，点「显示密码」后可见，再点「隐藏密码」恢复', async () => {
    browserLanguage('zh-CN')
    const input = show()
    expect(input).toHaveAttribute('type', 'password')
    await userEvent.click(screen.getByRole('button', { name: '显示密码' }))
    expect(input).toHaveAttribute('type', 'text')
    await userEvent.click(screen.getByRole('button', { name: '隐藏密码' }))
    expect(input).toHaveAttribute('type', 'password')
  })

  it('英文界面的开关是英文', () => {
    browserLanguage('en-US')
    show()
    expect(screen.getByRole('button', { name: 'Show password' })).toBeInTheDocument()
  })

  it('错误信息与输入框关联', () => {
    const input = show('请输入密码')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('请输入密码')
    expect(screen.getByRole('alert')).toHaveTextContent('请输入密码')
  })
})
