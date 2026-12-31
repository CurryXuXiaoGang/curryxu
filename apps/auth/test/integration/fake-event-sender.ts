import { AccountEventSender, type SendResult } from '../../src/account-events/account-event-sender'

// 默认失败：事件行留在库里，别的用例数行数才不受后台发送影响
const DEFAULT_RESULT: SendResult = { ok: false, httpStatus: 404 }

export class FakeEventSender extends AccountEventSender {
  sent: { url: string; token: string }[] = []
  result: SendResult = DEFAULT_RESULT
  // 按完整地址单独给结果，没列出的用 result
  resultFor: Record<string, SendResult> = {}

  async send(url: string, token: string): Promise<SendResult> {
    this.sent.push({ url, token })
    return this.resultFor[url] ?? this.result
  }

  reset(): void {
    this.sent = []
    this.result = DEFAULT_RESULT
    this.resultFor = {}
  }
}
