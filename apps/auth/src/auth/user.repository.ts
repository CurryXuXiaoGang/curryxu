import { Injectable } from '@nestjs/common'
import { DataSource, QueryFailedError } from 'typeorm'
import { User } from '../entities/user.entity'

const UNIQUE_VIOLATION = '23505'

export type NewUser = Pick<
  User,
  'email' | 'passwordHash' | 'nickname' | 'termsVersion' | 'termsAgreedAt'
>

@Injectable()
export class UserRepository {
  constructor(private readonly dataSource: DataSource) {}

  findByEmail(email: string): Promise<User | null> {
    return this.dataSource.getRepository(User).findOneBy({ email })
  }

  // 返回 null 表示邮箱已被占用
  async insert(user: NewUser, now: Date): Promise<User | null> {
    const repo = this.dataSource.getRepository(User)
    try {
      return await repo.save(repo.create({ ...user, createdAt: now, updatedAt: now }))
    } catch (error) {
      if (error instanceof QueryFailedError) {
        const { code } = error.driverError as { code?: unknown }
        if (code === UNIQUE_VIOLATION) return null
      }
      throw error
    }
  }
}
