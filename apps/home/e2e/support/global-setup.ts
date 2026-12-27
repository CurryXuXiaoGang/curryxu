import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { SOCIAL_FIXTURE } from './social-fixture.ts'

// 假站点直接读 dist/：每次先按线上缺省地址重新构建，避免测到过期产物
export default function globalSetup() {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^VITE_.*_ORIGIN$/.test(name)),
  )
  env.VITE_SOCIAL_FIXTURE = JSON.stringify(SOCIAL_FIXTURE)
  execFileSync('pnpm', ['build'], {
    cwd: join(import.meta.dirname, '../..'),
    env,
    stdio: 'inherit',
  })
}
