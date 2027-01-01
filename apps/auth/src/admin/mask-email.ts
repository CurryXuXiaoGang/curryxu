// @ 前 n 个字符只留前一半，后面固定 ***，不透露长度。按码点数
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@')
  // 不像邮箱的整串不给
  if (at < 0) return '***'
  const local = [...email.slice(0, at)]
  return `${local.slice(0, Math.floor(local.length / 2)).join('')}***${email.slice(at)}`
}
