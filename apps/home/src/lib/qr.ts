/** 二维码标准要求四周留 4 格空白，少了有的手机扫不出来 */
const QUIET_ZONE = 4

/** 生成二维码：size 是边长（格），path 是深色格子。生成库按需加载，不进首屏 */
export async function qrPath(text: string): Promise<{ size: number; path: string }> {
  const { default: qrcode } = await import('qrcode-generator')
  // 0：按内容长度自动选尺寸
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  const count = qr.getModuleCount()
  let path = ''
  for (let row = 0; row < count; row++) {
    for (let start = 0; start < count; start++) {
      if (!qr.isDark(row, start)) continue
      let end = start + 1
      while (end < count && qr.isDark(row, end)) end++
      // 相邻的深色格子连成一条，中间不留缝
      const width = end - start
      path += `M${start + QUIET_ZONE} ${row + QUIET_ZONE}h${width}v1h-${width}z`
      start = end
    }
  }
  return { size: count + 2 * QUIET_ZONE, path }
}
