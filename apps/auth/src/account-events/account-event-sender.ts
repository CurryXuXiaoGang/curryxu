export type SendResult =
  { ok: true } | { ok: false; httpStatus: number } | { ok: false; errorName: string }

export abstract class AccountEventSender {
  abstract send(url: string, token: string): Promise<SendResult>
}
