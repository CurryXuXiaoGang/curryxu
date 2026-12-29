import type { MigrationInterface, QueryRunner } from 'typeorm'

export class LanguageRev1767052800000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE users ADD COLUMN language_rev integer NOT NULL DEFAULT 0')
    // 计数为 0 按没选过处理，已经选过的账号要从 1 起
    await queryRunner.query('UPDATE users SET language_rev = 1 WHERE language IS NOT NULL')
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE users DROP COLUMN language_rev')
  }
}
