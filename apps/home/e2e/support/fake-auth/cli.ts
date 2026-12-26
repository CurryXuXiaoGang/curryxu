// 本机开发用：在 4000 端口代替登录服务，验证码打印在终端
import { createServer } from 'node:http'
import { createFakeAuth } from './server.ts'

const PORT = 4000

const { handle } = createFakeAuth({
  origins: {
    home: 'http://localhost:5174',
    secretary: 'http://localhost:5173',
    blog: 'http://localhost:3001',
  },
  cookieDomain: null,
  secure: false,
  onMail: ({ email, purpose, code }) => console.log(`${email} ${purpose} 验证码 ${code}`),
})

createServer(handle).listen(PORT, 'localhost', () => {
  console.log(`假登录服务 http://localhost:${PORT}，数据只在内存里，重启即清空`)
})
