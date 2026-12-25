import { Controller, Get } from '@nestjs/common'
import { LegalService } from './legal.service'

@Controller('api/legal')
export class LegalController {
  constructor(private readonly legal: LegalService) {}

  @Get('terms')
  getTerms() {
    return this.legal.getDocument('terms')
  }

  @Get('privacy')
  getPrivacy() {
    return this.legal.getDocument('privacy')
  }

  @Get('version')
  getVersion() {
    return this.legal.getVersion()
  }
}
