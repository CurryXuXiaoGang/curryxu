import { useRef, useState, type CSSProperties } from 'react'
import { useMediaQuery } from '../../../components/useMediaQuery'
import { useI18n } from '../../../lib/i18n'
import { content } from '../content'
import sections from '../sections.module.css'
import { socialConfig, type SocialConfig } from './config'
import { visiblePlatforms, type VisiblePlatform } from './platforms'
import styles from './social.module.css'
import { WeChatDialog } from './WeChatDialog'

function TileContent({ platform }: { platform: VisiblePlatform }) {
  const { lang } = useI18n()
  return (
    <>
      <picture>
        {platform.darkIcon && (
          <source srcSet={platform.darkIcon} media="(prefers-color-scheme: dark)" />
        )}
        <img className={styles.icon} src={platform.icon} alt="" />
      </picture>
      <svg className={styles.arrow} viewBox="0 0 16 16" aria-hidden="true">
        <path d="M5 11l6-6M6 5h5v5" />
      </svg>
      <span className={styles.name}>{platform.name[lang]}</span>
      {platform.handle && <span className={styles.handle}>{platform.handle}</span>}
    </>
  )
}

/** 不足这个数就静止 */
const MIN_LOOPING = 4
/** 循环时每半段至少这么多个方格，才能铺满宽屏 */
const HALF_TILES = 12
const SECONDS_PER_TILE = 5

/** 自媒体入口：一个平台都没配置时连标题也不渲染 */
export function SocialRow({ config = socialConfig }: { config?: SocialConfig }) {
  const { lang, t } = useI18n()
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [paused, setPaused] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)
  const wechatTile = useRef<HTMLButtonElement>(null)
  const platforms = visiblePlatforms(config)
  if (platforms.length === 0) return null
  const wechat = platforms.find((platform) => platform.qr)

  // 焦点交给第一份的方格：点开弹窗的可能是重复份，它不能取得焦点。
  // preventScroll：鼠标用户的页面不跟着跳；键盘用户由下面的 onFocus 滚到可见
  const closeQr = () => {
    setQrOpen(false)
    wechatTile.current?.focus({ preventScroll: true })
  }

  const looping = platforms.length >= MIN_LOOPING && !reduced
  // 动画平移整条的一半：两半完全相同，每半段各重复 repeats 份
  const repeats = looping ? Math.ceil(HALF_TILES / platforms.length) : 1
  const copies = looping ? repeats * 2 : 1
  // React 用 CSSOM 写 style 属性，不受 style-src 'self' 限制
  const duration = {
    '--loop-duration': `${platforms.length * repeats * SECONDS_PER_TILE}s`,
  } as CSSProperties

  return (
    <section className={sections.section} aria-labelledby="social-title">
      <div className={`container ${styles.head}`}>
        <h2 id="social-title" className={sections.sectionTitle}>
          {content[lang].findMeOn}
        </h2>
        {looping && (
          <button
            type="button"
            className={styles.pause}
            aria-label={paused ? t.play : t.pause}
            onClick={() => setPaused(!paused)}
          >
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d={paused ? 'M3 1l8 5-8 5z' : 'M2 1h3v10H2zM7 1h3v10H7z'} />
            </svg>
          </button>
        )}
      </div>
      <div className={looping ? styles.loop : styles.still}>
        <ul
          className={paused ? `${styles.track} ${styles.paused}` : styles.track}
          style={looping ? duration : undefined}
          // 浏览器不会把只露出一部分的焦点元素滚进来，这里补上
          onFocus={({ target }) => {
            if (target.matches(':focus-visible')) {
              target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
            }
          }}
        >
          {Array.from({ length: copies }, (_, copy) =>
            platforms.map((platform) => {
              // 只有第一份可读、可聚焦；其余只为接续画面，仍可用鼠标点
              const tabIndex = copy === 0 ? undefined : -1
              return (
                <li
                  key={`${copy}-${platform.id}`}
                  className={styles.item}
                  aria-hidden={copy === 0 ? undefined : true}
                  // 鼠标点重复的方格照常打开，但不让焦点落在对读屏隐藏的元素上
                  onMouseDown={copy === 0 ? undefined : (event) => event.preventDefault()}
                >
                  {platform.url ? (
                    <a
                      className={styles.tileLink}
                      href={platform.url}
                      target="_blank"
                      rel="noopener"
                      tabIndex={tabIndex}
                    >
                      <TileContent platform={platform} />
                    </a>
                  ) : (
                    <button
                      type="button"
                      className={styles.tileLink}
                      tabIndex={tabIndex}
                      ref={copy === 0 ? wechatTile : undefined}
                      onClick={() => setQrOpen(true)}
                    >
                      <TileContent platform={platform} />
                    </button>
                  )}
                </li>
              )
            }),
          )}
        </ul>
      </div>
      {wechat && (
        <WeChatDialog qr={wechat.qr!} handle={wechat.handle} open={qrOpen} onClose={closeQr} />
      )}
    </section>
  )
}
