import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

// 假站点直接读 dist/：每次先按线上缺省地址重新构建，避免测到过期产物
export default function globalSetup() {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^VITE_.*_ORIGIN$/.test(name)),
  )
  execFileSync('pnpm', ['build'], {
    cwd: join(import.meta.dirname, '../..'),
    env,
    stdio: 'inherit',
  })
}
