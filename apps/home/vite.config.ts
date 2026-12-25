import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    // 端口被占就失败：换端口会让 Origin 对不上，5173 又是秘书网页的
    port: 5174,
    strictPort: true,
    // changeOrigin 保持 false：登录服务要看到页面自己的 Origin
    proxy: { '/api': { target: 'http://localhost:4000', changeOrigin: false } },
  },
})
