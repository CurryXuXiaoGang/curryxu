import type { ReactNode } from 'react'

export const routes: { path: string; element: ReactNode }[] = [
  { path: '/', element: <h1>curryxu</h1> },
  { path: '/login', element: <h1>登录</h1> },
  { path: '/register', element: <h1>注册</h1> },
  { path: '/forgot-password', element: <h1>重置密码</h1> },
  { path: '/account', element: <h1>账号</h1> },
  { path: '/legal/terms', element: <h1>用户协议</h1> },
  { path: '/legal/privacy', element: <h1>隐私政策</h1> },
]
