import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm'
import { User } from './user.entity'

@Entity('totp_recovery_codes')
export class RecoveryCode {
  @PrimaryGeneratedColumn('identity', {
    type: 'bigint',
    generatedIdentity: 'BY DEFAULT',
    primaryKeyConstraintName: 'totp_recovery_codes_pkey',
  })
  id!: string

  @Index('idx_totp_recovery_codes_user_id')
  @Column({ name: 'user_id', type: 'bigint' })
  userId!: string

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'totp_recovery_codes_user_id_fkey' })
  user?: User

  // 恢复码的 SHA-256（十六进制），库里不存恢复码本身
  @Column({ name: 'code_hash', type: 'char', length: 64 })
  codeHash!: string

  @Column({ name: 'used_at', type: 'timestamptz', nullable: true })
  usedAt!: Date | null

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date
}
