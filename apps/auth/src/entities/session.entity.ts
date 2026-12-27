import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm'
import { User } from './user.entity'

@Entity('auth_sessions')
@Unique('auth_sessions_token_hash_key', ['tokenHash'])
export class Session {
  @PrimaryGeneratedColumn('identity', {
    type: 'bigint',
    generatedIdentity: 'BY DEFAULT',
    primaryKeyConstraintName: 'auth_sessions_pkey',
  })
  id!: string

  @Index('idx_auth_sessions_user_id')
  @Column({ name: 'user_id', type: 'bigint' })
  userId!: string

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'auth_sessions_user_id_fkey' })
  user?: User

  // 刷新令牌的 SHA-256（十六进制），库里不存令牌本身
  @Column({ name: 'token_hash', type: 'char', length: 64 })
  tokenHash!: string

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date

  // 本会话通过两步验证的时间；空表示没通过
  @Column({ name: 'mfa_at', type: 'timestamptz', nullable: true })
  mfaAt!: Date | null

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date
}
