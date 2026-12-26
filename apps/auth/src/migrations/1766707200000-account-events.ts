import type { MigrationInterface, QueryRunner } from 'typeorm'

export class AccountEvents1766707200000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE account_events (
        id uuid PRIMARY KEY,
        user_id bigint NOT NULL,
        type varchar(32) NOT NULL,
        target varchar(32) NOT NULL,
        attempts integer NOT NULL DEFAULT 0,
        next_attempt_at timestamptz NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `)
    await queryRunner.query(`CREATE INDEX idx_account_events_user_id ON account_events (user_id)`)
    await queryRunner.query(`
      CREATE INDEX idx_account_events_next_attempt_at ON account_events (next_attempt_at)
    `)
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE account_events')
  }
}
