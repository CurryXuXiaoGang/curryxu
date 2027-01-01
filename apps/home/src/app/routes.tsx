import { lazy, Suspense, type ReactNode } from 'react'
import { HomePage } from '../features/home'
import { ForgotPasswordPage, LoginPage, RegisterPage } from '../features/sign-in'
import type { MessageKey } from '../lib/i18n'
import { AdminError } from './AdminError'
import { LocalizedShell } from './LocalizedShell'
import { LocalizedError, ShowcaseError } from './RouteError'

// 懒加载：dompurify 不进首屏
const LegalPage = lazy(() =>
  import('../features/legal').then((module) => ({ default: module.LegalPage })),
)

const DownloadPage = lazy(() =>
  import('../features/download').then((module) => ({ default: module.DownloadPage })),
)

// 懒加载：只有登录后用得到；不分出去，/news 的首屏超过 150 KB
const AccountPage = lazy(() =>
  import('../features/account').then((module) => ({ default: module.AccountPage })),
)

const NewsPage = lazy(() =>
  import('../features/daily-news').then((module) => ({ default: module.NewsPage })),
)

// 懒加载：只有站长用得到
const AdminPage = lazy(() =>
  import('../features/admin').then((module) => ({ default: module.AdminPage })),
)

const legal = (kind: 'terms' | 'privacy') => (
  <Suspense>
    {/* key：换一份协议时重新加载，不留着上一份正文 */}
    <LegalPage key={kind} kind={kind} />
  </Suspense>
)

// 账号与协议页面
const localized: { path: string; title: MessageKey; element: ReactNode; error?: MessageKey }[] = [
  { path: '/login', title: 'signIn', element: <LoginPage /> },
  { path: '/register', title: 'register', element: <RegisterPage /> },
  { path: '/forgot-password', title: 'resetPassword', element: <ForgotPasswordPage /> },
  {
    path: '/account',
    title: 'account',
    element: (
      <Suspense>
        <AccountPage />
      </Suspense>
    ),
  },
  { path: '/legal/terms', title: 'termsTitle', element: legal('terms'), error: 'legalLoadFailed' },
  {
    path: '/legal/privacy',
    title: 'privacyTitle',
    element: legal('privacy'),
    error: 'legalLoadFailed',
  },
]

export const routes = [
  {
    path: '/',
    element: (
      <LocalizedShell variant="showcase">
        <HomePage />
      </LocalizedShell>
    ),
    errorElement: (
      <LocalizedShell variant="showcase">
        <ShowcaseError />
      </LocalizedShell>
    ),
  },
  {
    path: '/news',
    element: (
      <LocalizedShell title="dailyNews" variant="showcase">
        <Suspense>
          <NewsPage />
        </Suspense>
      </LocalizedShell>
    ),
    errorElement: (
      <LocalizedShell title="dailyNews" variant="showcase">
        <ShowcaseError title="dailyNews" />
      </LocalizedShell>
    ),
  },
  {
    path: '/download',
    element: (
      <LocalizedShell title="secretary" variant="showcase">
        <Suspense>
          <DownloadPage />
        </Suspense>
      </LocalizedShell>
    ),
    errorElement: (
      <LocalizedShell title="secretary" variant="showcase">
        <ShowcaseError title="secretary" />
      </LocalizedShell>
    ),
  },
  // 不套 LocalizedShell：页眉和页脚会让别人看出这不是一个 404
  {
    path: '/admin',
    element: (
      <Suspense>
        <AdminPage />
      </Suspense>
    ),
    errorElement: <AdminError />,
  },
  ...localized.map(({ path, title, element, error = 'serviceUnavailable' }) => ({
    path,
    element: <LocalizedShell title={title}>{element}</LocalizedShell>,
    errorElement: (
      <LocalizedShell title={title}>
        <LocalizedError title={title} message={error} />
      </LocalizedShell>
    ),
  })),
]
