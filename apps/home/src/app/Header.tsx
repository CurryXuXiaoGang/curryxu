import { useId, useSyncExternalStore } from 'react'
import { useDisclosure } from '../components/useDisclosure'
import { useI18n } from '../lib/i18n'
import styles from './Header.module.css'
import { NAV, type NavItem } from './nav'
import { useAccountEntry, type AccountEntry } from './useAccountEntry'

/** 断点 768px（设计基线 §8）。只渲染当前宽度用的那一套导航，Tab 顺序才与看到的一致 */
const NARROW = '(max-width: 767.98px)'

function subscribeViewport(onChange: () => void) {
  const query = window.matchMedia(NARROW)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

const isNarrow = () => window.matchMedia(NARROW).matches

type Link = Extract<NavItem, { kind: 'link' }>
type Group = Extract<NavItem, { kind: 'group' }>

function DropdownGroup({ label, items }: Group) {
  const { t } = useI18n()
  const { open, toggle, buttonRef, panelRef } = useDisclosure()
  const id = useId()
  return (
    <li className={styles.group}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.navLink}
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
      >
        {t[label]}
        <span className={styles.chevron} aria-hidden="true" />
      </button>
      <ul
        id={id}
        ref={(node) => {
          panelRef.current = node
        }}
        className={styles.dropdown}
        hidden={!open}
      >
        {items.map((item) => (
          <li key={item.href}>
            <a href={item.href} className={styles.dropdownLink}>
              <span className={styles.itemLabel}>{t[item.label]}</span>
              <span className={styles.itemDescription}>{t[item.description]}</span>
            </a>
          </li>
        ))}
      </ul>
    </li>
  )
}

function AccountLink({ entry, className }: { entry: AccountEntry; className: string }) {
  const { t } = useI18n()
  const signedIn = entry === 'signed-in'
  const [word, otherWord] = signedIn ? [t.account, t.signIn] : [t.signIn, t.account]
  return (
    <a
      href={signedIn ? '/account' : '/login'}
      className={className}
      style={entry === 'pending' ? { visibility: 'hidden' } : undefined}
    >
      <span className={styles.accountLabel} data-other={otherWord}>
        <span>{word}</span>
      </span>
    </a>
  )
}

function DesktopNav({ entry }: { entry: AccountEntry }) {
  const { t } = useI18n()
  return (
    <nav aria-label={t.mainNav}>
      <ul className={styles.list}>
        {NAV.map((item) =>
          item.kind === 'group' ? (
            <DropdownGroup key={item.label} {...item} />
          ) : (
            <li key={item.label}>
              {item.label === 'account' ? (
                <AccountLink entry={entry} className={styles.navLink} />
              ) : (
                <a href={item.href} className={styles.navLink}>
                  {t[item.label]}
                </a>
              )}
            </li>
          ),
        )}
      </ul>
    </nav>
  )
}

/** 菜单里先列链接，再按分组列出 */
function MobileMenu({ entry }: { entry: AccountEntry }) {
  const { t } = useI18n()
  const { open, toggle, buttonRef, panelRef } = useDisclosure()
  const id = useId()
  const links = NAV.filter((item): item is Link => item.kind === 'link')
  const groups = NAV.filter((item): item is Group => item.kind === 'group')
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={styles.menuButton}
        aria-label={t.menu}
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
      >
        <span className={styles.menuIcon} aria-hidden="true" />
      </button>
      <nav
        id={id}
        ref={(node) => {
          panelRef.current = node
        }}
        aria-label={t.mainNav}
        className={`container ${styles.sheet}`}
        hidden={!open}
      >
        <ul>
          {links.map(({ label, href }) => (
            <li key={label}>
              {label === 'account' ? (
                <AccountLink entry={entry} className={styles.sheetLink} />
              ) : (
                <a href={href} className={styles.sheetLink}>
                  {t[label]}
                </a>
              )}
            </li>
          ))}
        </ul>
        {groups.map(({ label, items }) => (
          <div key={label}>
            <p id={`${id}-${label}`} className={styles.groupTitle}>
              {t[label]}
            </p>
            <ul aria-labelledby={`${id}-${label}`}>
              {items.map((item) => (
                <li key={item.href}>
                  <a href={item.href} className={styles.sheetLink}>
                    {t[item.label]}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </>
  )
}

export function Header() {
  const { lang, t, setLang, fixed } = useI18n()
  const narrow = useSyncExternalStore(subscribeViewport, isNarrow)
  const other = lang === 'zh' ? 'en' : 'zh'
  const entry = useAccountEntry()
  return (
    <header className={styles.header}>
      <div className={`container ${styles.inner}`}>
        <a href="/" className={styles.siteName}>
          curryxu
        </a>
        {!narrow && <DesktopNav entry={entry} />}
        {!fixed && (
          <button
            type="button"
            className={styles.language}
            lang={other === 'zh' ? 'zh-CN' : 'en'}
            onClick={() => setLang(other)}
          >
            {t.otherLanguage}
          </button>
        )}
        {narrow && <MobileMenu entry={entry} />}
      </div>
    </header>
  )
}
