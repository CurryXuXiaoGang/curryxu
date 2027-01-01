// CloudFront Functions（runtime cloudfront-js-2.0），只挂在默认行为上。
// 不用自定义错误页：它对整个分发生效，会把 /api 的 403、404 换成网页。

// 新增页面路由时同步改这里，测试会和 src/app/routes.tsx 比对
const PAGES = [
  '/',
  '/news',
  '/download',
  '/login',
  '/register',
  '/forgot-password',
  '/account',
  '/admin',
  '/legal/terms',
  '/legal/privacy',
]

// 函数读不了文件，且自己生成的响应不能指望分发的响应头策略；测试和 headers.json 比对
const SECURITY_HEADERS = {
  'content-security-policy': {
    value:
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self' https://blog.curryxu.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
  },
  'strict-transport-security': { value: 'max-age=31536000' },
  'x-content-type-options': { value: 'nosniff' },
  'x-frame-options': { value: 'DENY' },
  'referrer-policy': { value: 'strict-origin-when-cross-origin' },
}

function notFound(request) {
  const header = request.headers['accept-language']
  const language = header ? header.value.trim().toLowerCase() : ''
  const zh = language === '' || language.startsWith('zh')
  const title = zh ? '页面不存在' : 'Page not found'
  const home = zh ? '回到主页' : 'Back to home'
  return {
    statusCode: 404,
    statusDescription: 'Not Found',
    headers: Object.assign(
      { 'content-type': { value: 'text/html; charset=utf-8' } },
      SECURITY_HEADERS,
    ),
    body: {
      encoding: 'text',
      data: `<!doctype html>
<html lang="${zh ? 'zh-CN' : 'en'}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<link rel="stylesheet" href="/404.css">
</head>
<body>
<main>
<h1>${title}</h1>
<p><a href="/">${home}</a></p>
</main>
</body>
</html>
`,
    },
  }
}

// CloudFront 按函数名调用，这里没有 export
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function handler(event) {
  const request = event.request
  const uri = request.uri
  const path = uri.length > 1 && uri.endsWith('/') ? uri.slice(0, -1) : uri
  if (PAGES.includes(path)) {
    request.uri = '/index.html'
    return request
  }
  // /index.html 只是改写的目标，不是页面地址
  if (uri !== '/index.html' && /\.[A-Za-z0-9]+$/.test(uri)) return request
  return notFound(request)
}
