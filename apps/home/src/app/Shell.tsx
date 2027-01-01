import { useLayoutEffect, type ReactNode } from 'react'
import { Footer } from '../components/Footer'
import { Header } from './Header'

export function Shell({
  children,
  skipLabel = '跳到正文',
  variant = 'default',
}: {
  children: ReactNode
  skipLabel?: string
  /** showcase：主页、下载页与后台，换底色、带页脚，正文不限宽，各区块自己套 .container */
  variant?: 'default' | 'showcase'
}) {
  useLayoutEffect(() => {
    if (variant !== 'showcase') return
    document.documentElement.dataset.page = 'showcase'
    return () => {
      delete document.documentElement.dataset.page
    }
  }, [variant])
  return (
    <>
      <a href="#main" className="skip-link">
        {skipLabel}
      </a>
      <Header />
      <main id="main">{children}</main>
      {variant === 'showcase' && <Footer />}
    </>
  )
}
