import { useI18n, type Lang } from '.'

/** 只给测试用：页眉的切换按钮做出来之前，组件测试用它切换语言 */
export function SwitchLang({ to }: { to: Lang }) {
  const { setLang } = useI18n()
  return (
    <button type="button" onClick={() => setLang(to)}>
      切换到 {to}
    </button>
  )
}
