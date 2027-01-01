import { useEffect } from 'react'
import { detectLang } from '../../lib/i18n/detect'
import { notFoundText } from './text'

/** 别人看到的样子和边缘的 404 页一样：语言跟随浏览器，样式用同一份 /404.css */
export function NotFoundView() {
  const { lang, title, home } = notFoundText[detectLang(navigator)]

  useEffect(() => {
    document.documentElement.lang = lang
    document.title = title
  }, [lang, title])

  return (
    <>
      {/* 不写 precedence：写了会一直留在 head 里，离开这页还在起作用 */}
      <link rel="stylesheet" href="/404.css" />
      <main>
        <h1>{title}</h1>
        <p>
          <a href="/">{home}</a>
        </p>
      </main>
    </>
  )
}
