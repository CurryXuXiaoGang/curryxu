import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'

type Headers = Record<string, { value: string }>

export interface ViewerRequest {
  method: string
  uri: string
  headers: Headers
}

export interface ViewerResponse {
  statusCode: number
  statusDescription: string
  headers: Headers
  body: { encoding: 'text'; data: string }
}

export type Handler = (event: { request: ViewerRequest }) => ViewerRequest | ViewerResponse

// CloudFront Functions 的源码不能带 export，只能当脚本执行后取里面的名字
function evaluate<T>(file: string, name: string): T {
  const source = readFileSync(join(import.meta.dirname, file), 'utf8')
  return runInNewContext(`${source}\n${name}`) as T
}

export const loadViewerRequest = () => evaluate<Handler>('viewer-request.js', 'handler')

export const loadPages = () => evaluate<string[]>('viewer-request.js', 'PAGES')

export const loadDailyRequest = () => evaluate<Handler>('daily-request.js', 'handler')
