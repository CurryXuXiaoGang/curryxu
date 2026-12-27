import { useI18n, type Lang } from '.'

/** 只给测试用：不套页眉渲染单个页面的组件测试，用它切换语言 */
export function SwitchLang({ to }: { to: Lang }) {
  const { setLang } = useI18n()
  return (
    <button type="button" onClick={() => setLang(to)}>
      切换到 {to}
    </button>
  )
}
