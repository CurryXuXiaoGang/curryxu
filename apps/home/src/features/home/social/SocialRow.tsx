import {
  useCallback,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import { useMediaQuery } from '../../../components/useMediaQuery'
import { useI18n } from '../../../lib/i18n'
import { content } from '../content'
import sections from '../sections.module.css'
import { socialConfig, type SocialConfig } from './config'
import { visiblePlatforms, type PlatformId, type VisiblePlatform } from './platforms'
import styles from './social.module.css'
import { WeChatDialog } from './WeChatDialog'

function TileContent({ platform, load }: { platform: VisiblePlatform; load: boolean }) {
  const { lang } = useI18n()
  return (
    <>
      <picture>
        {load && platform.darkIcon && (
          <source srcSet={platform.darkIcon} media="(prefers-color-scheme: dark)" />
        )}
        <img className={styles.icon} src={load ? platform.icon : undefined} alt="" />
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
/** 触屏上横向移动超过这么多像素才算划动。不能小于平台的点按容差，否则一下点按会又停住又打开 */
const SWIPE_SLOP = 15

/** 自媒体入口：一个平台都没配置时连标题也不渲染 */
export function SocialRow({ config = socialConfig }: { config?: SocialConfig }) {
  const { lang, t } = useI18n()
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [paused, setPaused] = useState(false)
  const [openQr, setOpenQr] = useState<PlatformId>()
  const openedByPointer = useRef(false)
  /** 二维码平台第一份的方格 */
  const qrTiles = useRef<Partial<Record<PlatformId, HTMLButtonElement | null>>>({})
  const [load, setLoad] = useState(() => typeof IntersectionObserver === 'undefined')
  // 看整个区块而不是逐个图标：横向移动、被裁掉的方格要等移进来才会被浏览器判定为可见，那时再取就晚了
  const watchNear = useCallback((section: HTMLElement) => {
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setLoad(true)
      },
      { rootMargin: '200px 0px' },
    )
    observer.observe(section)
    return () => observer.disconnect()
  }, [])
  /** 正在按着的手指：x 是上次处理到的位置 */
  const finger = useRef<{ x: number; y: number; swiping: boolean }>(null)
  // Chromium 在 touch-action 不许滚动时，快速划动后仍算有惯性滑动，紧接着的一次点按会被拿去停住它。
  // 认出横向划动后拦下 touchmove 就不会有惯性。React 的 onTouchMove 是 passive，拦不了，只能自己监听
  const preventFling = useCallback((row: HTMLUListElement) => {
    const onTouchMove = (event: TouchEvent) => {
      // 第二根手指放下后是双指缩放，留给浏览器
      if (finger.current?.swiping && event.touches.length === 1 && event.cancelable) {
        event.preventDefault()
      }
    }
    row.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => row.removeEventListener('touchmove', onTouchMove)
  }, [])
  const platforms = visiblePlatforms(config)
  if (platforms.length === 0) return null

  const openQrFrom = (id: PlatformId, { detail, currentTarget }: MouseEvent) => {
    // 键盘触发的 click 的 detail 是 0
    openedByPointer.current = detail > 0
    // 指针打开时这一排不能留着焦点：关弹窗时浏览器会把它还回来并可能算作 :focus-visible，这一排就停住了
    const focused = document.activeElement
    if (detail > 0 && focused instanceof HTMLElement) {
      if (currentTarget.closest('ul')!.contains(focused)) focused.blur()
    }
    setOpenQr(id)
  }

  // 键盘打开的才把焦点交给第一份的方格。指针打开的不能交：Safari 点按钮不给焦点，
  // 之后脚本给的焦点会算作 :focus-visible。preventScroll：滚到可见由下面的 onFocus 做
  const closeQr = (id: PlatformId) => {
    setOpenQr(undefined)
    if (!openedByPointer.current) qrTiles.current[id]?.focus({ preventScroll: true })
  }

  const looping = platforms.length >= MIN_LOOPING && !reduced
  // 动画平移整条的一半：两半完全相同，每半段各重复 repeats 份
  const repeats = looping ? Math.ceil(HALF_TILES / platforms.length) : 1
  const copies = looping ? repeats * 2 : 1
  // React 用 CSSOM 写 style 属性，不受 style-src 'self' 限制
  const duration = {
    '--loop-duration': `${platforms.length * repeats * SECONDS_PER_TILE}s`,
  } as CSSProperties

  // 触屏划动直接拨动画的时间：位置不跳，首尾相接没有尽头。竖向划动由 touch-action 留给浏览器
  const press = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' || !event.isPrimary) return
    finger.current = { x: event.clientX, y: event.clientY, swiping: false }
  }
  const swipe = (event: PointerEvent<HTMLUListElement>) => {
    const from = finger.current
    // 键盘聚焦时没有动画，这一排本身就能原生滚动
    const animation = event.currentTarget.getAnimations?.()[0]
    if (!from || !event.isPrimary || !animation) return
    const moved = event.clientX - from.x
    if (!from.swiping) {
      if (Math.abs(moved) <= SWIPE_SLOP || Math.abs(moved) <= Math.abs(event.clientY - from.y)) {
        return
      }
      from.swiping = true
      setPaused(true)
    } else {
      const period = Number(animation.effect!.getTiming().duration)
      // 动画的一个周期正好移过整条的一半
      const shift = (moved / (event.currentTarget.offsetWidth / 2)) * period
      const time = (Number(animation.currentTime) - shift) % period
      animation.currentTime = (time + period) % period
    }
    from.x = event.clientX
  }
  const release = () => {
    finger.current = null
  }

  return (
    <section ref={watchNear} className={sections.section} aria-labelledby="social-title">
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
          ref={looping ? preventFling : undefined}
          className={paused ? `${styles.track} ${styles.paused}` : styles.track}
          style={looping ? duration : undefined}
          onPointerDown={looping ? press : undefined}
          onPointerMove={looping ? swipe : undefined}
          onPointerUp={release}
          onPointerCancel={release}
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
                      <TileContent platform={platform} load={load} />
                    </a>
                  ) : (
                    <button
                      type="button"
                      className={styles.tileLink}
                      tabIndex={tabIndex}
                      ref={
                        copy === 0
                          ? (tile) => {
                              qrTiles.current[platform.id] = tile
                            }
                          : undefined
                      }
                      onClick={(event) => openQrFrom(platform.id, event)}
                    >
                      <TileContent platform={platform} load={load} />
                    </button>
                  )}
                </li>
              )
            }),
          )}
        </ul>
      </div>
      {platforms.map(
        (platform) =>
          platform.qr && (
            <WeChatDialog
              key={platform.id}
              title={platform.name[lang]}
              qr={platform.qr}
              alt={platform.id === 'wechat' ? t.wechatQrAlt : t.wechatChannelsQrAlt}
              handle={platform.handle}
              open={openQr === platform.id}
              onClose={() => closeQr(platform.id)}
            />
          ),
      )}
    </section>
  )
}
