import { useLayoutEffect, type ReactNode } from 'react'
import { I18nProvider, useI18n, type MessageKey } from '../lib/i18n'
import { Shell } from './Shell'

type Props = {
  /** 页面名字，用在标签页标题里；主页没有，标题只是站名 */
  title?: MessageKey
  children: ReactNode
}

function TranslatedShell({ title, children }: Props) {
  const { t } = useI18n()
  const name = title && t[title]
  useLayoutEffect(() => {
    document.title = name ? `${name} - curryxu` : 'curryxu'
  }, [name])
  return <Shell skipLabel={t.skipToContent}>{children}</Shell>
}

/** 页面外壳：带上语言状态、标签页标题和页眉 */
export function LocalizedShell({ title, children }: Props) {
  return (
    <I18nProvider>
      <TranslatedShell title={title}>{children}</TranslatedShell>
    </I18nProvider>
  )
}
