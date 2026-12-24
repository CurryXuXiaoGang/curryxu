import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { SendResetCodeResult } from '@/features/account/actions/send-reset-code'

// ── Mock setup ─────────────────────────────────────────────────────────────

vi.mock('@/features/account/actions/send-reset-code', () => ({
  sendResetCodeAction: vi.fn(),
}))

import { sendResetCodeAction } from '@/features/account/actions/send-reset-code'
import { RESET_CODE_SENT_MESSAGE } from '@/features/account/reset-copy'

let savedMatchMedia: Window['matchMedia']

beforeEach(() => {
  vi.mocked(sendResetCodeAction).mockReset()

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
  vi.useRealTimers()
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

describe('发送重置密码验证码 / 发送成功后进入冷却', () => {
  it('成功后 RESET_CODE_SENT_MESSAGE 出现在 .codeRow 的下一个兄弟元素里，按钮倒计时后恢复', async () => {
    vi.useFakeTimers()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })

    vi.mocked(sendResetCodeAction).mockResolvedValue({ ok: true, resendAfterSeconds: 60 })

    renderForm()
    await user.type(screen.getByLabelText('邮箱', { exact: true }), 'alice@example.com')
    await user.click(screen.getByRole('button', { name: '获取验证码' }))

    await act(async () => {
      await Promise.resolve()
    })

    expect(screen.getByText(RESET_CODE_SENT_MESSAGE)).toBeInTheDocument()

    const btn = screen.getByRole('button', { name: '60 秒后重发' })
    expect(btn).toBeDisabled()

    // The success message is the next sibling of .codeRow
    const codeRow = btn.parentElement!
    expect(codeRow.nextElementSibling?.textContent).toContain(RESET_CODE_SENT_MESSAGE)

    // Advance 1 second
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByRole('button', { name: '59 秒后重发' })).toBeDisabled()

    // Advance to end of countdown
    act(() => {
      vi.advanceTimersByTime(59000)
    })
    expect(screen.getByRole('button', { name: '获取验证码' })).not.toBeDisabled()
  })
})

describe('发送重置密码验证码 / 邮箱格式错误', () => {
  it('输入 alice@ 点击后邮箱输入框下方出现提示、焦点在邮箱输入框、动作未调用', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.type(screen.getByLabelText('邮箱', { exact: true }), 'alice@')
    await user.click(screen.getByRole('button', { name: '获取验证码' }))

    expect(screen.getByLabelText('邮箱', { exact: true })).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('邮箱', { exact: true })).toHaveFocus()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(vi.mocked(sendResetCodeAction)).not.toHaveBeenCalled()
  })
})

describe('发送重置密码验证码 / 请求过于频繁', () => {
  it('失败返回 retryAfterSeconds:40 时提示在按钮行下方、按钮文字「40 秒后重发」', async () => {
    vi.useFakeTimers()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })

    vi.mocked(sendResetCodeAction).mockResolvedValue({
      ok: false,
      message: '发送太频繁，请 40 秒后再试',
      retryAfterSeconds: 40,
    } satisfies SendResetCodeResult)

    renderForm()
    await user.type(screen.getByLabelText('邮箱', { exact: true }), 'alice@example.com')
    await user.click(screen.getByRole('button', { name: '获取验证码' }))

    await act(async () => {
      await Promise.resolve()
    })

    const btn = screen.getByRole('button', { name: '40 秒后重发' })
    expect(btn).toBeDisabled()

    // Alert is next sibling of .codeRow (button's parent)
    const codeRow = btn.parentElement!
    const sibling = codeRow.nextElementSibling
    expect(sibling?.querySelector('[role="alert"]') ?? sibling).not.toBeNull()
  })
})

describe('发送重置密码验证码 / 每小时发送次数用尽', () => {
  it('retryAfterSeconds:1800 时按钮文字仍为「获取验证码」且无倒计时', async () => {
    const user = userEvent.setup()

    vi.mocked(sendResetCodeAction).mockResolvedValue({
      ok: false,
      message: '该邮箱发送验证码次数过多，请稍后再试',
      retryAfterSeconds: 1800,
    } satisfies SendResetCodeResult)

    renderForm()
    await user.type(screen.getByLabelText('邮箱', { exact: true }), 'alice@example.com')
    await user.click(screen.getByRole('button', { name: '获取验证码' }))

    await screen.findByRole('alert')
    expect(screen.getByRole('alert')).toHaveTextContent('该邮箱发送验证码次数过多，请稍后再试')
    expect(screen.getByRole('button', { name: '获取验证码' })).not.toBeDisabled()
    expect(screen.queryByText(/\d+ 秒后重发/)).toBeNull()
  })
})

describe('发送重置密码验证码 / 邮件发送失败时可立即重试', () => {
  it('503 失败时按钮不进入冷却、三个输入框内容保留', async () => {
    const user = userEvent.setup()

    vi.mocked(sendResetCodeAction).mockResolvedValue({
      ok: false,
      message: '邮件发送失败，请稍后重试',
    } satisfies SendResetCodeResult)

    renderForm()
    await user.type(screen.getByLabelText('邮箱', { exact: true }), 'alice@example.com')
    await user.type(screen.getByLabelText('验证码', { exact: true }), '123456')
    await user.type(screen.getByLabelText('新密码', { exact: true }), 'Abc12345!')
    await user.click(screen.getByRole('button', { name: '获取验证码' }))

    await screen.findByRole('alert')
    expect(screen.getByRole('alert')).toHaveTextContent('邮件发送失败，请稍后重试')

    expect(screen.getByLabelText('邮箱', { exact: true })).toHaveValue('alice@example.com')
    expect(screen.getByLabelText('验证码', { exact: true })).toHaveValue('123456')
    expect(screen.getByLabelText('新密码', { exact: true })).toHaveValue('Abc12345!')

    expect(screen.getByRole('button', { name: '获取验证码' })).not.toBeDisabled()
  })
})

describe('重置流程不泄露邮箱是否已注册 / 已注册邮箱发送验证码也不出现已注册提示', () => {
  it('页面上同时只有一个 alert，且没有「该邮箱已注册」「去登录」「未注册」', async () => {
    const user = userEvent.setup()

    vi.mocked(sendResetCodeAction).mockResolvedValue({
      ok: false,
      message: '发送太频繁，请 40 秒后再试',
      retryAfterSeconds: 40,
    } satisfies SendResetCodeResult)

    renderForm()
    await user.type(screen.getByLabelText('邮箱', { exact: true }), 'alice@example.com')
    await user.click(screen.getByRole('button', { name: '获取验证码' }))

    await screen.findByRole('alert')

    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.queryByText(/该邮箱已注册/)).toBeNull()
    expect(screen.queryByText(/去登录/)).toBeNull()
    expect(screen.queryByText(/未注册/)).toBeNull()
  })
})

describe('发送重置密码验证码 / 发送中不可重入', () => {
  it('连续点击两次只调用一次 sendResetCodeAction', async () => {
    let resolveCode!: (v: SendResetCodeResult) => void
    vi.mocked(sendResetCodeAction).mockReturnValue(
      new Promise<SendResetCodeResult>((resolve) => {
        resolveCode = resolve
      }),
    )

    const user = userEvent.setup()
    renderForm()

    await user.type(screen.getByLabelText('邮箱', { exact: true }), 'alice@example.com')

    const btn = screen.getByRole('button', { name: '获取验证码' })
    await user.click(btn)
    await user.click(btn)

    expect(vi.mocked(sendResetCodeAction)).toHaveBeenCalledTimes(1)

    resolveCode({ ok: false, message: 'done' })
  })
})

describe('发送重置密码验证码 / 倒计时结束后状态播报被清空，再次发送会重新播报', () => {
  it('倒计时结束后 role="status" 容器为空，再次发送后容器再次含「验证码已发送」', async () => {
    vi.useFakeTimers()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })

    vi.mocked(sendResetCodeAction).mockResolvedValue({ ok: true, resendAfterSeconds: 60 })

    renderForm()
    await user.type(screen.getByLabelText('邮箱', { exact: true }), 'alice@example.com')
    await user.click(screen.getByRole('button', { name: '获取验证码' }))

    await act(async () => {
      await Promise.resolve()
    })

    const liveRegion = screen.getByRole('status')
    expect(liveRegion.textContent).toBe('验证码已发送')

    // Advance past full countdown
    act(() => {
      vi.advanceTimersByTime(60000)
    })

    // Live region must be cleared after countdown ends
    expect(liveRegion.textContent).toBe('')

    // Second send: live region must re-announce
    await user.click(screen.getByRole('button', { name: '获取验证码' }))

    await act(async () => {
      await Promise.resolve()
    })

    expect(liveRegion.textContent).toBe('验证码已发送')
  })
})
