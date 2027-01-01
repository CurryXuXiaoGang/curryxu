import { SiteClient, type SiteReply } from '../../src/admin/site-client'

// 默认像两个站都还没提供接口：测试不能请求到本机可能在跑的真子站
export class FakeSiteClient extends SiteClient {
  asked: { url: string; token: string }[] = []
  // 按地址里的片段给结果
  answers: Record<string, () => Promise<SiteReply>> = {}

  async get(url: string, token: string): Promise<SiteReply> {
    this.asked.push({ url, token })
    const answer = Object.entries(this.answers).find(([part]) => url.includes(part))?.[1]
    return answer ? answer() : { ok: false, httpStatus: 404 }
  }

  reset(): void {
    this.asked = []
    this.answers = {}
  }
}
