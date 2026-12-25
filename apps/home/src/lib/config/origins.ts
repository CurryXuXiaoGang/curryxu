export type Origins = { home: string; secretary: string; blog: string }

export function readOrigins(env: Record<string, string | undefined>): Origins {
  return {
    home: env.VITE_HOME_ORIGIN || 'https://curryxu.com',
    secretary: env.VITE_SECRETARY_ORIGIN || 'https://mysecretary.curryxu.com',
    blog: env.VITE_BLOG_ORIGIN || 'https://blog.curryxu.com',
  }
}

// 逐个写出变量名，构建时才会被替换成字面值
export const origins: Origins = readOrigins({
  VITE_HOME_ORIGIN: import.meta.env.VITE_HOME_ORIGIN,
  VITE_SECRETARY_ORIGIN: import.meta.env.VITE_SECRETARY_ORIGIN,
  VITE_BLOG_ORIGIN: import.meta.env.VITE_BLOG_ORIGIN,
})
