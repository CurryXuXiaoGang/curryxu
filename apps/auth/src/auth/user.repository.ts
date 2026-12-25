import { Injectable } from '@nestjs/common'
import { DataSource } from 'typeorm'
import { User } from '../entities/user.entity'

@Injectable()
export class UserRepository {
  constructor(private readonly dataSource: DataSource) {}

  findByEmail(email: string): Promise<User | null> {
    return this.dataSource.getRepository(User).findOneBy({ email })
  }
}
