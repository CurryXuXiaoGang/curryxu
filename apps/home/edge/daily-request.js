// CloudFront Functions（runtime cloudfront-js-2.0），只挂在 /daily/* 行为上。
// 源是 aidaily 桶的公开目录，只放行日期列表和日文件两种名字。

const DAILY_FILE = /^\/daily\/(index|\d{4}-\d{2}-\d{2})\.json$/

// CloudFront 按函数名调用，这里没有 export
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function handler(event) {
  const request = event.request
  if (DAILY_FILE.test(request.uri)) return request
  return {
    statusCode: 404,
    statusDescription: 'Not Found',
    headers: {
      'content-type': { value: 'text/plain; charset=utf-8' },
      'x-content-type-options': { value: 'nosniff' },
      'content-security-policy': { value: "default-src 'none'; sandbox; frame-ancestors 'none'" },
    },
    body: { encoding: 'text', data: 'Not Found\n' },
  }
}
