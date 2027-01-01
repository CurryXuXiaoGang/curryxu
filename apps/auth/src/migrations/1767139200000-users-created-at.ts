import type { MigrationInterface, QueryRunner } from 'typeorm'

// 只加索引，旧版服务照常读写。账号是百级，建索引瞬间完成
export class UsersCreatedAt1767139200000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE INDEX idx_users_created_at ON users (created_at, id)')
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX idx_users_created_at')
  }
}
