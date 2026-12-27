import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common'
import type { Response } from 'express'
import { t, type MessageKey } from '../i18n/messages'
import { logFailure } from '../logging'

interface ErrorBody {
  statusCode: number
  message: string
  retryAfterSeconds?: number
  mfaRequired?: true
}

type ErrorExtra = Pick<ErrorBody, 'mfaRequired'>

// 单独的子类：只有它的提示可以原样给访客
class ApiError extends HttpException {}

function body(
  statusCode: number,
  key: MessageKey,
  params?: Record<string, string | number>,
  retryAfterSeconds?: number,
  extra?: ErrorExtra,
): ErrorBody {
  return {
    statusCode,
    message: t(key, params),
    ...(retryAfterSeconds !== undefined && { retryAfterSeconds }),
    ...extra,
  }
}

export function apiError(
  status: number,
  key: MessageKey,
  params?: Record<string, string | number>,
  retryAfterSeconds?: number,
  extra?: ErrorExtra,
): HttpException {
  return new ApiError(body(status, key, params, retryAfterSeconds, extra), status)
}

// 普通 Express 中间件里的错误到不了过滤器，用这个保持同样的格式和语言
export function sendApiError(res: Response, status: number, key: MessageKey): void {
  res.status(status).json(body(status, key))
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>()
    const reply = this.toBody(exception)
    res.status(reply.statusCode).json(reply)
  }

  private toBody(exception: unknown): ErrorBody {
    if (exception instanceof ApiError) return exception.getResponse() as ErrorBody
    if (exception instanceof HttpException) {
      const status = exception.getStatus()
      if (status < 500) return body(status, 'request.invalid')
    }
    logFailure('request_failed', exception)
    return body(HttpStatus.INTERNAL_SERVER_ERROR, 'server.error')
  }
}
