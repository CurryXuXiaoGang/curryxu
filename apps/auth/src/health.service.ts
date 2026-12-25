import { Injectable } from '@nestjs/common'
import { DatabaseRepository } from './database.repository'

@Injectable()
export class HealthService {
  constructor(private readonly database: DatabaseRepository) {}

  async isDatabaseReachable(): Promise<boolean> {
    try {
      await this.database.ping()
      return true
    } catch {
      return false
    }
  }
}
