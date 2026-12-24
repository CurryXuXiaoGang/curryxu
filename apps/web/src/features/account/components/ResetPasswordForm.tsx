'use client'

import { useState } from 'react'
import { TextField } from '@/components/form/TextField'
import { PasswordField } from '@/components/form/PasswordField'
import styles from './account-form.module.css'

interface ResetPasswordFormProps {
  next?: string
}

export function ResetPasswordForm({ next }: ResetPasswordFormProps) {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')

  // Login link preserves next so users can return to their destination after resetting
  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : '/login'

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    // Task 6 will wire the submit action; prevent default for now
    e.preventDefault()
  }

  return (
    <div className={styles.container}>
      <form className={styles.form} onSubmit={handleSubmit}>
        <TextField
          id="email"
          label="邮箱"
          type="email"
          value={email}
          onChange={setEmail}
          autoComplete="email"
        />

        <div className={styles.codeRow}>
          <div className={styles.codeField}>
            <TextField
              id="code"
              label="验证码"
              type="text"
              value={code}
              onChange={setCode}
              autoComplete="one-time-code"
            />
          </div>
          <button type="button" className={styles.getCodeButton}>
            获取验证码
          </button>
        </div>

        <PasswordField
          id="newPassword"
          label="新密码"
          value={newPassword}
          onChange={setNewPassword}
          autoComplete="new-password"
        />

        <button type="submit" className={styles.submitButton}>
          重置密码
        </button>
      </form>

      <a href={loginHref} className={styles.forgotEntry}>
        返回登录
      </a>
    </div>
  )
}
