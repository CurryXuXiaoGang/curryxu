import type { MigrationInterface, QueryRunner } from 'typeorm'

export class UserLanguage1766966400000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE users ADD COLUMN language varchar(2)
       CONSTRAINT users_language_check CHECK (language IN ('zh','en'))`,
    )
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE users DROP COLUMN language')
  }
}
