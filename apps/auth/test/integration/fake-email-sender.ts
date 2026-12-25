import { type EmailMessage, EmailSender } from '../../src/email/email-sender'

export class FakeEmailSender extends EmailSender {
  sent: EmailMessage[] = []
  failNext = false

  async send(message: EmailMessage): Promise<void> {
    if (this.failNext) {
      this.failNext = false
      throw new Error('provider down')
    }
    this.sent.push(message)
  }

  lastCode(): string {
    const code = this.sent.at(-1)?.text.match(/\d{6}/)?.[0]
    if (!code) throw new Error('没有发出过验证码')
    return code
  }

  reset(): void {
    this.sent = []
    this.failNext = false
  }
}
