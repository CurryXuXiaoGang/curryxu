export type SiteReply =
  { ok: true; body: unknown } | { ok: false; httpStatus?: number; errorName?: string }

// 抽象类同时当注入令牌，测试换成假实现
export abstract class SiteClient {
  abstract get(url: string, token: string): Promise<SiteReply>
  abstract post(url: string, token: string, body: unknown): Promise<SiteReply>
}
