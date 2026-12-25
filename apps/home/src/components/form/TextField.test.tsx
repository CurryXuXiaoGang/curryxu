import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { TextField } from './TextField'

describe('账号页面的外观与可访问性 / TextField', () => {
  it('label 与输入框关联，缺省 type 为 text、name 为 id，没有错误标记', () => {
    render(<TextField id="nickname" label="昵称" value="" onChange={vi.fn()} />)
    const input = screen.getByLabelText('昵称')
    expect(input).toHaveAttribute('type', 'text')
    expect(input).toHaveAttribute('name', 'nickname')
    expect(input).not.toHaveAttribute('aria-invalid')
    expect(input).not.toHaveAttribute('aria-describedby')
  })

  it('错误信息与输入框关联', () => {
    render(
      <TextField
        id="email"
        label="邮箱"
        type="email"
        value=""
        onChange={vi.fn()}
        error="请输入正确的邮箱地址"
      />,
    )
    const input = screen.getByLabelText('邮箱')
    expect(input).toHaveAttribute('type', 'email')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('请输入正确的邮箱地址')
  })

  it('输入时把新值交给 onChange', async () => {
    const onChange = vi.fn()
    render(<TextField id="email" label="邮箱" value="" onChange={onChange} />)
    await userEvent.type(screen.getByLabelText('邮箱'), 'a')
    expect(onChange).toHaveBeenCalledWith('a')
  })
})
