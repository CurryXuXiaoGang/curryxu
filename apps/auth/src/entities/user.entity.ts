import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm'
import type { Language } from '../i18n/language'

@Entity('users')
@Unique('users_email_key', ['email'])
@Check('users_language_check', `language IN ('zh','en')`)
@Index('idx_users_created_at', ['createdAt', 'id'])
export class User {
  @PrimaryGeneratedColumn('identity', {
    type: 'bigint',
    generatedIdentity: 'BY DEFAULT',
    primaryKeyConstraintName: 'users_pkey',
  })
  id!: string

  // 规范化（trim + 小写）后的邮箱
  @Column({ type: 'varchar', length: 254 })
  email!: string

  @Column({ name: 'password_hash', type: 'varchar', length: 255 })
  passwordHash!: string

  @Column({ name: 'password_updated_at', type: 'timestamptz', nullable: true })
  passwordUpdatedAt!: Date | null

  @Column({ type: 'varchar', length: 64, nullable: true })
  nickname!: string | null

  // 昵称每写成功一次加 1
  @Column({ name: 'nickname_rev', type: 'integer', default: 0 })
  nicknameRev!: number

  // 1 = 正常，3 = 已封禁；注销时整行删除
  @Column({ type: 'smallint', default: 1 })
  status!: number

  @Column({ name: 'failed_login_count', type: 'smallint', default: 0 })
  failedLoginCount!: number

  @Column({ name: 'locked_until', type: 'timestamptz', nullable: true })
  lockedUntil!: Date | null

  @Column({ name: 'terms_version', type: 'varchar', length: 20, nullable: true })
  termsVersion!: string | null

  @Column({ name: 'terms_agreed_at', type: 'timestamptz', nullable: true })
  termsAgreedAt!: Date | null

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date

  // 账号语言；null = 没选过
  @Column({ type: 'varchar', length: 2, nullable: true })
  language!: Language | null

  // 语言每写成功一次加 1
  @Column({ name: 'language_rev', type: 'integer', default: 0 })
  languageRev!: number
}
