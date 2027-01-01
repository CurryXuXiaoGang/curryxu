import form from '../components/form/form.module.css'
import { navigate } from '../lib/navigate'

/** 后台脚本没下载下来：这时还不知道是谁，不提后台两个字 */
export function AdminError() {
  return (
    <main>
      <h1>暂时打不开</h1>
      <button type="button" className={form.secondaryButton} onClick={() => navigate.reload()}>
        重新载入
      </button>
    </main>
  )
}
