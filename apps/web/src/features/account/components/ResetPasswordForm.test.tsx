import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// ── Mock setup ─────────────────────────────────────────────────────────────

let savedMatchMedia: Window['matchMedia']

beforeEach(() => {
  savedMatchMedia = window.matchMedia
  window.matchMedia = vi.fn(
    (query: string) =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(() => true),
        addListener: vi.fn(),
        removeListener: vi.fn(),
      }) as unknown as MediaQueryList,
  ) as unknown as Window['matchMedia']
})

afterEach(() => {
  window.matchMedia = savedMatchMedia
})

import { ResetPasswordForm } from './ResetPasswordForm'

// ── Helpers ────────────────────────────────────────────────────────────────

function renderForm(props?: { next?: string }) {
  return render(<ResetPasswordForm {...props} />)
}

// ── Tests ──────────────────────────────────────────────────────────────────

describe('忘记密码页的内容与访问 / 访客看到的重置表单', () => {
  it('自上而下有标签为「邮箱」「验证码」「新密码」的三个输入框', () => {
    renderForm()
    // email and code are textbox; newPassword is password type (not textbox)
    const emailInput = screen.getByLabelText('邮箱', { exact: true })
    const codeInput = screen.getByLabelText('验证码', { exact: true })
    expect(emailInput).toBeInTheDocument()
    expect(codeInput).toBeInTheDocument()
    // newPassword field has type=password initially
    const newPasswordInput = screen.getByLabelText('新密码', { exact: true })
    expect(newPasswordInput).toBeInTheDocument()
    // Order: email before code, code before newPassword
    expect(
      emailInput.compareDocumentPosition(codeInput) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      codeInput.compareDocumentPosition(newPasswordInput) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('「邮箱」输入框 autocomplete 为 "email"', () => {
    renderForm()
    expect(screen.getByLabelText('邮箱', { exact: true })).toHaveAttribute('autocomplete', 'email')
  })

  it('「验证码」输入框 autocomplete 为 "one-time-code"', () => {
    renderForm()
    expect(screen.getByLabelText('验证码', { exact: true })).toHaveAttribute(
      'autocomplete',
      'one-time-code',
    )
  })

  it('「新密码」输入框 autocomplete 为 "new-password"', () => {
    renderForm()
    expect(screen.getByLabelText('新密码', { exact: true })).toHaveAttribute(
      'autocomplete',
      'new-password',
    )
  })

  it('有按钮「获取验证码」（type="button"）', () => {
    renderForm()
    const btn = screen.getByRole('button', { name: '获取验证码' })
    expect(btn).toBeInTheDocument()
    expect(btn).toHaveAttribute('type', 'button')
  })

  it('有按钮「重置密码」（type="submit"）', () => {
    renderForm()
    const btn = screen.getByRole('button', { name: '重置密码' })
    expect(btn).toBeInTheDocument()
    expect(btn).toHaveAttribute('type', 'submit')
  })

  it('页面上没有复选框', () => {
    renderForm()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('点击「显示密码」后「新密码」输入框 type 变为 text，按钮名称变为「隐藏密码」', async () => {
    const user = userEvent.setup()
    renderForm()
    const newPasswordInput = screen.getByLabelText('新密码', { exact: true })
    expect(newPasswordInput).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: '显示密码' }))
    expect(newPasswordInput).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: '隐藏密码' })).toBeInTheDocument()
  })
})

describe('忘记密码页的内容与访问 / 返回登录保留来源页', () => {
  it('无 next 时「返回登录」链接指向 /login', () => {
    renderForm()
    const link = screen.getByRole('link', { name: '返回登录' })
    expect(link).toHaveAttribute('href', '/login')
  })

  it('next="/account" 时「返回登录」链接指向 /login?next=%2Faccount', () => {
    renderForm({ next: '/account' })
    const link = screen.getByRole('link', { name: '返回登录' })
    expect(link).toHaveAttribute('href', '/login?next=%2Faccount')
  })
})
