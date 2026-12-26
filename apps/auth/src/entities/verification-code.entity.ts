import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm'

export type VerificationPurpose = 'register' | 'reset_password'

@Entity('auth_verification_codes')
@Index('idx_auth_codes_email_purpose_created', ['email', 'purpose', 'createdAt'])
export class VerificationCode {
  @PrimaryGeneratedColumn('identity', {
    type: 'bigint',
    generatedIdentity: 'BY DEFAULT',
    primaryKeyConstraintName: 'auth_verification_codes_pkey',
  })
  id!: string

  @Column({ type: 'varchar', length: 254 })
  email!: string

  @Column({ type: 'varchar', length: 20 })
  purpose!: VerificationPurpose

  // HMAC-SHA256(code)，库里不存明文
  @Column({ name: 'code_hash', type: 'varchar', length: 64 })
  codeHash!: string

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date

  @Column({ type: 'smallint', default: 0 })
  attempts!: number

  // 已使用或已被新码取代
  @Column({ name: 'consumed_at', type: 'timestamptz', nullable: true })
  consumedAt!: Date | null

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date
}
