// 后台的时间一律按北京时间。sv-SE 的写法正好是 2027-01-01 11:04
const beijing = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
  dateStyle: 'short',
  timeStyle: 'short',
})

export const at = (iso: string) => beijing.format(new Date(iso))
export const day = (iso: string) => at(iso).slice(0, 10)
export const clock = (iso: string) => at(iso).slice(11)
