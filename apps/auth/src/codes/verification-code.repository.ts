import { Injectable } from '@nestjs/common'
import { DataSource, IsNull, LessThan } from 'typeorm'
import { VerificationCode, type VerificationPurpose } from '../entities/verification-code.entity'

// 实体仓库在请求时才取：应用启动时数据库可能还没连上
@Injectable()
export class VerificationCodeRepository {
  constructor(private readonly dataSource: DataSource) {}

  findRecent(email: string, purpose: VerificationPurpose, take: number) {
    return this.repo().find({ where: { email, purpose }, order: { createdAt: 'DESC' }, take })
  }

  // 旧码作废和新码落库要么都发生，要么都不发生
  async replace(
    code: Pick<VerificationCode, 'email' | 'purpose' | 'codeHash' | 'expiresAt'>,
    now: Date,
  ): Promise<void> {
    const { email, purpose } = code
    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        VerificationCode,
        { email, purpose, consumedAt: IsNull() },
        { consumedAt: now },
      )
      await manager.insert(VerificationCode, { ...code, createdAt: now, updatedAt: now })
    })
  }

  // 一条语句里判断并加一，并发猜测也超不过上限
  async claimAttempt(id: string, now: Date, max: number): Promise<boolean> {
    const result = await this.repo()
      .createQueryBuilder()
      .update(VerificationCode)
      .set({ attempts: () => 'attempts + 1' })
      .where('id = :id AND consumed_at IS NULL AND expires_at > :now AND attempts < :max', {
        id,
        now,
        max,
      })
      .execute()
    return !!result.affected
  }

  async consume(id: string, now: Date): Promise<boolean> {
    const result = await this.repo().update({ id, consumedAt: IsNull() }, { consumedAt: now })
    return !!result.affected
  }

  async deleteCreatedBefore(before: Date): Promise<void> {
    await this.repo().delete({ createdAt: LessThan(before) })
  }

  private repo() {
    return this.dataSource.getRepository(VerificationCode)
  }
}
