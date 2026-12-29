import { origins } from '../lib/config/origins'
import type { MessageKey } from '../lib/i18n'

export type NavItem =
  | { kind: 'link'; label: MessageKey; href: string }
  | {
      kind: 'group'
      label: MessageKey
      items: { label: MessageKey; description: MessageKey; href: string }[]
    }

/** 页眉导航。以后加一项只改这里 */
export const NAV: NavItem[] = [
  { kind: 'link', label: 'blog', href: origins.blog },
  { kind: 'link', label: 'secretary', href: origins.secretary },
  { kind: 'link', label: 'dailyNews', href: '/news' },
  {
    kind: 'group',
    label: 'download',
    items: [{ label: 'secretary', description: 'secretaryTagline', href: '/download' }],
  },
  { kind: 'link', label: 'account', href: '/account' },
]
