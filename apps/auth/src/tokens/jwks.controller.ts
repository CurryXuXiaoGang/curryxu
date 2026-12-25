import { Controller, Get, Inject } from '@nestjs/common'
import { KEY_SET, type KeySet } from './keys'

@Controller('api/auth')
export class JwksController {
  constructor(@Inject(KEY_SET) private readonly keys: KeySet) {}

  @Get('jwks.json')
  getJwks() {
    return { keys: this.keys.publicJwks }
  }
}
