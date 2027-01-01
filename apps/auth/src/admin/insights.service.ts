// 占位实现，下一步接上数据时去掉这行
/* eslint-disable @typescript-eslint/no-unused-vars */
import { Injectable, NotFoundException } from '@nestjs/common'
import type { Days } from './params'

// 账号编号列是 bigint：超过上限的不会有这个账号，不拿去查库
const MAX_ID = 9223372036854775807n

@Injectable()
export class InsightsService {
  async overview(_days: Days): Promise<object> {
    return {}
  }

  async users(_page: number): Promise<object> {
    return {}
  }

  async user(id: string): Promise<object> {
    if (BigInt(id) > MAX_ID) throw new NotFoundException()
    return {}
  }
}
