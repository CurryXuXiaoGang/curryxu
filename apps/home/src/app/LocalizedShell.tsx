import type { ReactNode } from 'react'
import { I18nProvider, useI18n } from '../lib/i18n'
import { Shell } from './Shell'

function TranslatedShell({ children }: { children: ReactNode }) {
  const { t } = useI18n()
  return <Shell skipLabel={t.skipToContent}>{children}</Shell>
}

/** 账号与协议页面的外壳：语言跟随浏览器 */
export function LocalizedShell({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <TranslatedShell>{children}</TranslatedShell>
    </I18nProvider>
  )
}
