import { lazy, Suspense, type ReactNode } from 'react'
import { HomePage } from '../features/home'
import { ForgotPasswordPage, LoginPage, RegisterPage } from '../features/sign-in'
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
const localized: { path: string; element: ReactNode }[] = [
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/account', element: <h1>账号</h1> },
  { path: '/legal/terms', element: legal('terms') },
  { path: '/legal/privacy', element: legal('privacy') },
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
  ...localized.map(({ path, element }) => ({
    path,
    element: <LocalizedShell>{element}</LocalizedShell>,
  })),
]
