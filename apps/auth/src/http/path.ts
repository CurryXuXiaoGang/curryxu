// Express 匹配路由时忽略大小写和一个结尾斜杠，按路径放行或放宽的判断要同样归一化
export function routeOf(path: string): string {
  return path.toLowerCase().replace(/\/$/, '')
}
