import { PostgreSqlContainer } from '@testcontainers/postgresql'
import type { TestProject } from 'vitest/node'

export interface TestPostgres {
  host: string
  port: number
  user: string
  password: string
  database: string
}

declare module 'vitest' {
  interface ProvidedContext {
    postgres: TestPostgres
  }
}

// 整次测试共用一个容器（本机内存有限），隔离靠每次启动应用时新建的库
export default async function setup(project: TestProject) {
  const container = await new PostgreSqlContainer('postgres:16.16').start()
  project.provide('postgres', {
    host: container.getHost(),
    port: container.getPort(),
    user: container.getUsername(),
    password: container.getPassword(),
    database: container.getDatabase(),
  })
  return async () => {
    await container.stop()
  }
}
