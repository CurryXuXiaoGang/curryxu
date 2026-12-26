import { useEffect } from 'react'

/** 从后退缓存恢复时页面不会重新加载，停在离开那一刻的样子；登录状态要重新判断 */
export function useBackCacheRestore(onRestore: () => void): void {
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) onRestore()
    }
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [onRestore])
}
