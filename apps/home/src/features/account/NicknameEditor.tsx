import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { flushSync } from 'react-dom'
import { FormAlert } from '../../components/form/FormAlert'
import { LiveStatus } from '../../components/form/LiveStatus'
import { TextField } from '../../components/form/TextField'
import form from '../../components/form/form.module.css'
import { useRevealOnChange } from '../../components/useRevealOnChange'
import type { AuthApi, User } from '../../lib/auth-api'
import { useI18n, type MessageKey } from '../../lib/i18n'
import { useLangBound } from '../../lib/i18n/useLangBound'
import { navigate } from '../../lib/navigate'
import { validateNickname } from '../sign-in'
import styles from './account.module.css'

const INPUT_ID = 'account-nickname'

/** 名片里就地改昵称 */
export function NicknameEditor({
  api,
  user,
  loginHref,
  held,
  codesUnsaved,
  leaving,
  onSaved,
}: {
  api: AuthApi
  user: User
  loginHref: string
  /** 现在不能改：恢复码还没确认保存（保存时会话失效会跳走），或正在退出、注销 */
  held: boolean
  /** 恢复码正在生成或还没确认保存 */
  codesUnsaved: boolean
  /** 正在退出或注销 */
  leaving: boolean
  onSaved(next: { nickname: string; nicknameRev: number }): void
}) {
  const { t } = useI18n()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')
  const [error, setError] = useState<MessageKey | null>(null)
  // 提交次数，给字段错误换节点用
  const [submits, setSubmits] = useState(0)
  // 服务端给的是某种语言的文字，换语言就丢
  const [serverMessage, setServerMessage] = useLangBound<string>()
  const [saveFailed, setSaveFailed] = useState(false)
  const [failures, setFailures] = useState(0)
  const [saved, setSaved] = useState(false)
  const [pending, setPending] = useState(false)
  // state 要等重新渲染才生效，挡不住连点
  const busy = useRef(false)
  const entry = useRef<HTMLButtonElement>(null)
  const formElement = useRef<HTMLFormElement>(null)
  const actions = useRef<HTMLDivElement>(null)
  useRevealOnChange(actions, failures)

  // 回复到达时要看当时的值：请求发出去之后，恢复码可能才开始生成
  const unsavedCodes = useRef(codesUnsaved)
  const leavingNow = useRef(leaving)
  useLayoutEffect(() => {
    unsavedCodes.current = codesUnsaved
    leavingNow.current = leaving
  }, [codesUnsaved, leaving])

  // 从后退缓存回来后这一块已经换掉，迟到的 401 不能再把页面带走
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const input = () => formElement.current?.querySelector('input')

  function clearMessages() {
    setError(null)
    setServerMessage(null)
    setSaveFailed(false)
  }

  // flushSync 后当场移焦点：iPhone 只在点按的处理函数里调 focus() 才弹出键盘
  function open() {
    if (held) return
    flushSync(() => {
      setValue(user.nickname ?? '')
      clearMessages()
      setSaved(false)
      setEditing(true)
    })
    input()?.focus()
  }

  function close() {
    flushSync(() => setEditing(false))
    entry.current?.focus()
  }

  function cancel() {
    if (!busy.current) close()
  }

  function keyDown(event: KeyboardEvent) {
    // 组字中的键归输入法。WebKit 上屏的那个回车 isComposing 已是 false，只能看 keyCode 229
    const composing = event.nativeEvent.isComposing || event.keyCode === 229
    // 取消默认动作，表单才不会隐式提交
    if (event.key === 'Enter' && composing) event.preventDefault()
    if (event.key === 'Escape' && !composing) cancel()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current || held) return
    clearMessages()
    const invalid = validateNickname(value)
    setError(invalid)
    setSubmits((n) => n + 1)
    if (invalid) {
      input()?.focus()
      return
    }

    busy.current = true
    setPending(true)
    const result = await api.setNickname(value.trim())
    // 恢复码没确认保存时不能跳走：按保存失败处理，确认之后再保存才去登录
    // 正在退出或注销时也不跳：服务端可能先处理了它，跳登录页会盖过回首页
    if (!result.ok && result.status === 401 && !unsavedCodes.current && !leavingNow.current) {
      // 保持进行中：页面马上离开
      if (mounted.current) navigate.replace(loginHref)
      return
    }
    busy.current = false
    setPending(false)
    if (!result.ok) {
      // 只有 400 的提示说得清要改什么。保存途中换了语言时它写不进去，还有「保存失败」兜底
      if (result.status === 400 && result.message !== null) setServerMessage(result.message)
      setSaveFailed(true)
      // 恢复码正在眼前、或页面正要离开时不滚动页面
      if (!unsavedCodes.current && !leavingNow.current) setFailures((n) => n + 1)
      return
    }
    // 拿带新昵称的访问令牌；失败也算保存成功，下次续期自然带上
    void api.refresh()
    // 等待时用户可能已经移到别处，不抢焦点
    const stayed =
      document.activeElement === document.body ||
      formElement.current?.contains(document.activeElement)
    flushSync(() => {
      onSaved(result.value)
      setSaved(true)
      setEditing(false)
    })
    if (stayed) entry.current?.focus()
  }

  const failure = serverMessage ?? (saveFailed && t.saveFailed)

  return (
    <div className={styles.nickname}>
      {editing ? (
        // noValidate：用本页自己的提示，不用浏览器的气泡
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Esc 和回车从输入框、按钮冒泡上来
        <form
          ref={formElement}
          noValidate
          className={form.form}
          onKeyDown={keyDown}
          onSubmit={(event) => void submit(event)}
        >
          <TextField
            id={INPUT_ID}
            label={t.nickname}
            autoComplete="nickname"
            enterKeyHint="done"
            value={value}
            onChange={(next) => {
              setValue(next)
              setError(null)
            }}
            hint={t.nicknameLength}
            error={error && t[error]}
            errorKey={submits}
          />
          <div ref={actions} className={form.actions}>
            {failure && (
              <FormAlert key={failures} tone="danger">
                {failure}
              </FormAlert>
            )}
            <div className={styles.choices}>
              <button
                type="button"
                className={form.secondaryButton}
                aria-disabled={pending || undefined}
                onClick={cancel}
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className={form.secondaryButton}
                aria-disabled={pending || held || undefined}
              >
                {pending ? t.saving : t.save}
              </button>
            </div>
          </div>
        </form>
      ) : (
        <button
          ref={entry}
          type="button"
          className={form.secondaryButton}
          aria-disabled={held || undefined}
          onClick={open}
        >
          {user.nickname ? t.editNickname : t.setNickname}
        </button>
      )}
      <LiveStatus>
        {saved && (
          <FormAlert tone="success" live={false}>
            {t.nicknameSaved}
          </FormAlert>
        )}
      </LiveStatus>
      <p className={styles.nicknameNote}>{t.nicknameShared}</p>
    </div>
  )
}
