import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { About } from './About'
import { AccountDeletedNotice } from './AccountDeletedNotice'
import { Hero } from './Hero'
import { LatestPosts } from './LatestPosts'
import { SocialRow } from './social/SocialRow'

export function HomePage() {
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
      <SocialRow />
      <LatestPosts />
      <About />
    </>
  )
}
