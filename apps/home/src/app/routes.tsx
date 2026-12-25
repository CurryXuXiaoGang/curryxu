import { lazy, Suspense, type ReactNode } from 'react'
import { AccountPage } from '../features/account'
import { HomePage } from '../features/home'
import { ForgotPasswordPage, LoginPage, RegisterPage } from '../features/sign-in'
import type { MessageKey } from '../lib/i18n'
import { LocalizedShell } from './LocalizedShell'
import { Shell } from './Shell'

// 懒加载：dompurify 不进首屏
const LegalPage = lazy(() =>
  import('../features/legal').then((module) => ({ default: module.LegalPage })),
)

const legal = (kind: 'terms' | 'privacy') => (
  <Suspense>
    {/* key：换一份协议时重新加载，不留着上一份正文 */}
    <LegalPage key={kind} kind={kind} />
  </Suspense>
)

// 账号与协议页面，语言跟随浏览器
const localized: { path: string; title: MessageKey; element: ReactNode }[] = [
  { path: '/login', title: 'signIn', element: <LoginPage /> },
  { path: '/register', title: 'register', element: <RegisterPage /> },
  { path: '/forgot-password', title: 'resetPassword', element: <ForgotPasswordPage /> },
  { path: '/account', title: 'account', element: <AccountPage /> },
  { path: '/legal/terms', title: 'termsTitle', element: legal('terms') },
  { path: '/legal/privacy', title: 'privacyTitle', element: legal('privacy') },
]

export const routes = [
  // 主页固定中文
  {
    path: '/',
    element: (
      <Shell>
        <HomePage />
      </Shell>
    ),
  },
  ...localized.map(({ path, title, element }) => ({
    path,
    element: <LocalizedShell title={title}>{element}</LocalizedShell>,
  })),
]
