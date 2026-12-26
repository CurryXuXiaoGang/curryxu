import { Logger } from '@nestjs/common'
import { type EmailMessage, EmailSender } from './email-sender'

// 只在本机用：唯一允许把邮箱和验证码打进日志的地方
export class MockEmailSender extends EmailSender {
  private readonly logger = new Logger('MockEmail')

  async send(message: EmailMessage): Promise<void> {
    this.logger.warn(`to=${message.to} subject=${message.subject}\n${message.text}`)
  }
}
