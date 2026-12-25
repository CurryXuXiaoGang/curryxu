import { Column, CreateDateColumn, Entity, Index, PrimaryColumn, UpdateDateColumn } from 'typeorm'

// 账号事件的发件箱
@Entity('account_events')
export class AccountEvent {
  // 应用生成：对方按它认重复，自增号在库重建后会重来
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'account_events_pkey' })
  id!: string

  // 不建外键：账号删掉后事件还要留到送达
  @Index('idx_account_events_user_id')
  @Column({ name: 'user_id', type: 'bigint' })
  userId!: string

  @Column({ type: 'varchar', length: 32 })
  type!: string

  @Column({ type: 'varchar', length: 32 })
  target!: string

  @Column({ type: 'integer', default: 0 })
  attempts!: number

  @Index('idx_account_events_next_attempt_at')
  @Column({ name: 'next_attempt_at', type: 'timestamptz' })
  nextAttemptAt!: Date

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date
}
