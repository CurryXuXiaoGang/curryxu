import { Injectable } from '@nestjs/common'
import { DataSource, QueryFailedError } from 'typeorm'
import { Session } from '../entities/session.entity'
import { User } from '../entities/user.entity'
import { UserTotp } from '../entities/user-totp.entity'
import type { Language } from '../i18n/language'

const UNIQUE_VIOLATION = '23505'
const MAX_FAILED_LOGINS = 5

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

  findById(id: string): Promise<User | null> {
    return this.dataSource.getRepository(User).findOneBy({ id })
  }

  // 一条语句里加一并判断，并发的失败才不会互相覆盖；到上限时锁定并把计数清零
  async recordLoginFailure(id: string, lockUntil: Date, now: Date): Promise<void> {
    await this.dataSource.query(
      `UPDATE users SET
         locked_until = CASE WHEN failed_login_count + 1 >= $2 THEN $3::timestamptz ELSE locked_until END,
         failed_login_count = CASE WHEN failed_login_count + 1 >= $2 THEN 0 ELSE failed_login_count + 1 END,
         updated_at = $4
       WHERE id = $1`,
      [id, MAX_FAILED_LOGINS, lockUntil, now],
    )
  }

  async clearLoginFailures(id: string, now: Date): Promise<void> {
    await this.dataSource
      .getRepository(User)
      .update(id, { failedLoginCount: 0, lockedUntil: null, updatedAt: now })
  }

  // 账号行必须先改：它和建会话时的 FOR SHARE 互斥，之后的删除才能看到所有用旧密码建出的会话
  async resetPasswordAndRevokeSessions(id: string, passwordHash: string, now: Date): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.update(User, id, {
        passwordHash,
        passwordUpdatedAt: now,
        failedLoginCount: 0,
        lockedUntil: null,
        updatedAt: now,
      })
      await manager.delete(Session, { userId: id })
      // 重置密码解除验证码试错上限：否则知道旧密码的人能一直让本人登不上
      await manager.update(
        UserTotp,
        { userId: id },
        { failedCount: 0, failedWindowStartedAt: null, updatedAt: now },
      )
    })
  }

  // 返回 false：账号不存在或非正常。重复同意同一版本要保留第一次的同意时间
  async agreeTerms(id: string, version: string, now: Date): Promise<boolean> {
    const [, affected] = await this.dataSource.query<[unknown[], number]>(
      `UPDATE users SET
         terms_agreed_at = CASE WHEN terms_version = $2::varchar THEN terms_agreed_at ELSE $3::timestamptz END,
         terms_version = $2::varchar,
         updated_at = $3::timestamptz
       WHERE id = $1 AND status = 1`,
      [id, version, now],
    )
    return affected > 0
  }

  // 同值写入也加一；加一和判断在一条语句里，并发改名不会互相覆盖。
  // 返回 null：账号不存在或非正常，或给了 ifRev 但修改次数对不上
  async updateNickname(
    id: string,
    nickname: string,
    now: Date,
    ifRev?: number,
  ): Promise<Pick<User, 'nickname' | 'nicknameRev'> | null> {
    const [rows] = await this.dataSource.query<[Pick<User, 'nickname' | 'nicknameRev'>[], number]>(
      `UPDATE users SET nickname = $2, nickname_rev = nickname_rev + 1, updated_at = $3
       WHERE id = $1 AND status = 1 AND ($4::bigint IS NULL OR nickname_rev = $4::bigint)
       RETURNING nickname, nickname_rev AS "nicknameRev"`,
      [id, nickname, now, ifRev ?? null],
    )
    return rows[0] ?? null
  }

  // 写法和 updateNickname 相同。返回 null：账号不存在或非正常，或给了 ifRev 但更新次数对不上
  async updateLanguage(
    id: string,
    language: Language,
    now: Date,
    ifRev?: number,
  ): Promise<{ language: Language; languageRev: number } | null> {
    const [rows] = await this.dataSource.query<
      [{ language: Language; languageRev: number }[], number]
    >(
      `UPDATE users SET language = $2, language_rev = language_rev + 1, updated_at = $3
       WHERE id = $1 AND status = 1 AND ($4::bigint IS NULL OR language_rev = $4::bigint)
       RETURNING language, language_rev AS "languageRev"`,
      [id, language, now, ifRev ?? null],
    )
    return rows[0] ?? null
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
