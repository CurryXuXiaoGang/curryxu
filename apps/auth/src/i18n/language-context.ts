import { AsyncLocalStorage } from 'node:async_hooks'
import type { NextFunction, Request, Response } from 'express'
import { DEFAULT_LANGUAGE, parseLanguage, type Language } from './language'

const storage = new AsyncLocalStorage<Language>()

export function runWithLanguage<T>(language: Language, fn: () => T): T {
  return storage.run(language, fn)
}

export function languageMiddleware(req: Request, _res: Response, next: NextFunction): void {
  runWithLanguage(parseLanguage(req.headers['accept-language']) ?? DEFAULT_LANGUAGE, next)
}

export function currentLanguage(): Language {
  return storage.getStore() ?? DEFAULT_LANGUAGE
}
