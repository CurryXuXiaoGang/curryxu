import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { NO_LINKS_DIST } from './no-links-dist.ts'
import { SOCIAL_FIXTURE } from './social-fixture.ts'

// 假站点直接读 dist/：每次先按线上缺省地址重新构建，避免测到过期产物
export default function globalSetup() {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^VITE_.*_ORIGIN$/.test(name)),
  )
  const build = (args: string[], fixture: string) =>
    execFileSync('pnpm', args, {
      cwd: join(import.meta.dirname, '../..'),
      env: { ...env, VITE_SOCIAL_FIXTURE: fixture },
      stdio: 'inherit',
    })
  build(['build'], JSON.stringify(SOCIAL_FIXTURE))
  // 一个都没配置的构建：仓库缺省值已经有账号，空串会回到缺省值
  build(['exec', 'vite', 'build', '--outDir', NO_LINKS_DIST], '{}')
}
