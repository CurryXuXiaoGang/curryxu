import { useEffect } from 'react'

// 页面不重新加载就登录、退出时，页眉靠这两个事件知道
const CHANGED = 'cx:session-changed'
const LOGIN_STARTING = 'cx:login-starting'

/** 登录状态变了：页眉重查 */
export function notifySessionChanged(): void {
  window.dispatchEvent(new Event(CHANGED))
}

/** 登录请求即将发出：在途查询的答复从此过时。不触发重查 */
export function notifyLoginStarting(): void {
  window.dispatchEvent(new Event(LOGIN_STARTING))
}

function useWindowEvent(type: string, listener: () => void): void {
  useEffect(() => {
    window.addEventListener(type, listener)
    return () => window.removeEventListener(type, listener)
  }, [type, listener])
}

export function useSessionChanged(onChange: () => void): void {
  useWindowEvent(CHANGED, onChange)
}

export function useLoginStarting(onStart: () => void): void {
  useWindowEvent(LOGIN_STARTING, onStart)
}
