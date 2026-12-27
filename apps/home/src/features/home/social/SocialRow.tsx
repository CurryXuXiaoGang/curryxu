import { useI18n } from '../../../lib/i18n'
import { content } from '../content'
import sections from '../sections.module.css'
import { socialConfig, type SocialConfig } from './config'
import { visiblePlatforms, type VisiblePlatform } from './platforms'
import styles from './social.module.css'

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

/** 自媒体入口：一个平台都没配置时连标题也不渲染 */
export function SocialRow({ config = socialConfig }: { config?: SocialConfig }) {
  const text = content[useI18n().lang]
  const platforms = visiblePlatforms(config)
  if (platforms.length === 0) return null

  return (
    <section className={sections.section} aria-labelledby="social-title">
      <div className="container">
        <h2 id="social-title" className={sections.sectionTitle}>
          {text.findMeOn}
        </h2>
      </div>
      <ul className={styles.row}>
        {platforms.map((platform) => (
          <li key={platform.id} className={styles.item}>
            {platform.url ? (
              <a className={styles.tileLink} href={platform.url} target="_blank" rel="noopener">
                <TileContent platform={platform} />
              </a>
            ) : (
              <button type="button" className={styles.tileLink}>
                <TileContent platform={platform} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
