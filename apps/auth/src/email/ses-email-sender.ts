import { SendEmailCommand, SESv2Client } from '@aws-sdk/client-sesv2'
import type { AuthConfig } from '../config'
import { type EmailMessage, EmailSender } from './email-sender'

const SEND_TIMEOUT_MS = 10_000

export interface SesClientLike {
  send(command: SendEmailCommand, options?: { abortSignal?: AbortSignal }): Promise<unknown>
}

export class SesEmailSender extends EmailSender {
  private readonly client: SesClientLike
  private readonly from: string

  constructor(config: AuthConfig, client?: SesClientLike) {
    super()
    const { sesRegion: region, sesFrom: from } = config
    if (!region || !from) {
      throw new Error('EMAIL_PROVIDER=ses 需要配置 SES_REGION 和 SES_FROM_ADDRESS')
    }
    this.from = from
    this.client = client ?? new SESv2Client({ region })
  }

  async send(message: EmailMessage): Promise<void> {
    await this.client.send(
      new SendEmailCommand({
        FromEmailAddress: this.from,
        Destination: { ToAddresses: [message.to] },
        Content: {
          Simple: {
            Subject: { Data: message.subject, Charset: 'UTF-8' },
            Body: {
              Text: { Data: message.text, Charset: 'UTF-8' },
              ...(message.html && { Html: { Data: message.html, Charset: 'UTF-8' } }),
            },
          },
        },
      }),
      { abortSignal: AbortSignal.timeout(SEND_TIMEOUT_MS) },
    )
  }
}
