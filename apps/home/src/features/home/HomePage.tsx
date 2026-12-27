import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { useI18n } from '../../lib/i18n'
import { AccountDeletedNotice } from './AccountDeletedNotice'
import { content } from './content'
import { Hero } from './Hero'

export function HomePage() {
  const { lang } = useI18n()
  const { hash } = useLocation()

  // 直接打开 /#about 时，浏览器找锚点时内容还没渲染出来
  useEffect(() => {
    if (hash === '#about') document.getElementById('about')?.scrollIntoView()
  }, [hash])

  return (
    <>
      <Hero>
        <AccountDeletedNotice />
      </Hero>
      <section id="about" className="container" aria-labelledby="about-title">
        <h2 id="about-title">{content[lang].aboutMe}</h2>
      </section>
    </>
  )
}
