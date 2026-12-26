import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FormAlert } from './FormAlert'

describe('账号页面的外观与可访问性 / FormAlert', () => {
  it.each([
    ['danger', 'alert'],
    ['success', 'status'],
    ['info', 'status'],
  ] as const)('%s：读屏角色为 %s，图标对读屏隐藏', (tone, role) => {
    render(<FormAlert tone={tone}>提示文字</FormAlert>)
    const alert = screen.getByRole(role)
    expect(alert).toHaveTextContent('提示文字')
    expect(alert.querySelector('[aria-hidden="true"]')).not.toBeNull()
  })
})
