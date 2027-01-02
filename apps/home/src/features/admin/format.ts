// 后台的时间一律按北京时间。sv-SE 的写法正好是 2027-01-01 11:04
const beijing = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
  dateStyle: 'short',
  timeStyle: 'short',
})

export const at = (iso: string) => beijing.format(new Date(iso))
/** 总览清单里的时间：北京时间是今年的不写年份 */
export const recent = (iso: string) => {
  const full = at(iso)
  return full.startsWith(at(new Date().toISOString()).slice(0, 5)) ? full.slice(5) : full
}
export const day = (iso: string) => at(iso).slice(0, 10)
export const clock = (iso: string) => at(iso).slice(11)
