import type { AuthConfig } from '../config'
import type { EmailSender } from './email-sender'
import { MockEmailSender } from './mock-email-sender'
import { SesEmailSender } from './ses-email-sender'

export function createEmailSender(config: AuthConfig): EmailSender {
  if (config.emailProvider === 'ses') return new SesEmailSender(config)
  if (config.appEnv !== 'local') {
    throw new Error('production 环境下 EMAIL_PROVIDER 不能是 mock')
  }
  return new MockEmailSender()
}
