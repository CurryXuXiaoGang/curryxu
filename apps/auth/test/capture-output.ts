import { vi } from 'vitest'

// 日志直接写 process 流，不经 console；用 vi.restoreAllMocks() 还原
export function captureOutput() {
  const chunks: string[] = []
  const grab = (chunk: unknown) => {
    chunks.push(String(chunk))
    return true
  }
  vi.spyOn(process.stdout, 'write').mockImplementation(grab)
  vi.spyOn(process.stderr, 'write').mockImplementation(grab)
  const text = () => chunks.join('')
  return { text, lines: () => text().split('\n').filter(Boolean) }
}
