import { useI18n } from '../../lib/i18n'
import { content } from './content'
import styles from './sections.module.css'

export function About() {
  const text = content[useI18n().lang]
  return (
    <section id="about" className={`container ${styles.section}`} aria-labelledby="about-title">
      <h2 id="about-title" className={styles.sectionTitle}>
        {text.aboutMe}
      </h2>

      <div className={styles.experience}>
        <h3 className={styles.subTitle}>{text.experienceTitle}</h3>
        {text.experience.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>

      <div className={styles.projects}>
        <h3 id="projects-title" className={styles.subTitle}>
          {text.projectsTitle}
        </h3>
        <ul className={styles.list} aria-labelledby="projects-title">
          {text.projects.map((project) => (
            <li key={project.title} className={styles.project}>
              <div>
                <h4 className={styles.projectTitle}>{project.title}</h4>
                <p className={styles.meta}>{project.meta}</p>
              </div>
              <p className={styles.projectText}>{project.text}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className={styles.facts}>
        <div className={styles.column}>
          <div>
            <h3 className={styles.subTitle}>{text.skillsTitle}</h3>
            <dl className={styles.list}>
              {text.skills.map(([kind, items]) => (
                <div key={kind} className={`${styles.row} ${styles.skill}`}>
                  <dt>{kind}</dt>
                  <dd>{items}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <h3 className={styles.subTitle}>{text.educationTitle}</h3>
            {text.education.map((line) => (
              <p key={line} className={styles.education}>
                {line}
              </p>
            ))}
          </div>
        </div>
        <div>
          <h3 id="certs-title" className={styles.subTitle}>
            {text.certsTitle}
          </h3>
          <ul className={styles.list} aria-labelledby="certs-title">
            {text.certs.map((cert) => (
              <li key={cert} className={styles.row}>
                {cert}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
