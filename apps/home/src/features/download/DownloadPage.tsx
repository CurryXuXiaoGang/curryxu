import icon from '../../components/app-icon.png'
import form from '../../components/form/form.module.css'
import { useI18n } from '../../lib/i18n'
import { origins } from '../../lib/config/origins'
import { content } from './content'
import styles from './DownloadPage.module.css'

/** 固定指向最新一版的安装包 */
const APK_URL =
  'https://github.com/CurryXuXiaoGang/mysecretary/releases/latest/download/mysecretary.apk'

export function DownloadPage() {
  const { lang } = useI18n()
  const text = content[lang]
  return (
    <div className={`container ${styles.page}`}>
      <div className={styles.intro}>
        <img className={styles.icon} src={icon} alt="" width="88" height="88" />
        <h1 className={styles.title}>{text.name}</h1>
        <p className={styles.tagline}>{text.tagline}</p>
        <ul className={styles.points}>
          {text.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        <div className={styles.actions}>
          <a className={`${form.primaryButton} ${styles.button}`} href={APK_URL}>
            {text.download}
          </a>
          <a className={`${form.secondaryButton} ${styles.button}`} href={origins.secretary}>
            {text.web}
          </a>
        </div>
        <p className={styles.meta}>{text.meta}</p>
      </div>
      <section className={styles.install} aria-labelledby="install-title">
        <h2 id="install-title" className={styles.installTitle}>
          {text.stepsTitle}
        </h2>
        <ol className={styles.steps} aria-labelledby="install-title">
          {text.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className={styles.other}>{text.other}</p>
      </section>
    </div>
  )
}
