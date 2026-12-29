// 链接文字里写了网址或域名时，它得和实际去向一致，手机上点之前看不到地址

// 中日韩文字常常紧挨着网址写，不算进域名里
const CJK = '[\\p{sc=Han}\\p{sc=Hiragana}\\p{sc=Katakana}\\p{sc=Hangul}]'
// 只匹配连续的一段再按点拆开：直接用正则认「若干标签加后缀」，长串上会回溯成平方级
const RUN = new RegExp(`(://)?((?:(?!${CJK})[\\p{L}\\p{M}\\p{N}.-])+|\\[[\\da-f:.]+\\])`, 'gu')
// 主机名后面的端口和路径，里面的点不代表又一个域名
const PATH = /(?::\d*)?[/?#][!-~]*/y
const SUFFIX = /^(?:(?:\p{L}\p{M}*){2,}|xn--[a-z\d-]+)$/u
const ADDRESS = /https?:\/\/|www\./
// 点两边加了空格，读者照样读成网址。点前面的空格正常句子里没有，一律去掉；
// 只有后面带空格时和英文句号分不开，仅在后面是常见域名后缀时去掉
const SPACED_DOT =
  /(?<=[\p{L}\p{M}\p{N}])(?:\s+\.\s*(?=[\p{L}\p{N}])|\.\s+(?=(?:com|cn|net|org|gov|edu|hk)(?![a-z\d])))/gu

// 全角与半角、大小写、看不见的字符都不影响读者把它读成哪个网址
function normalize(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[\p{Default_Ignorable_Code_Point}\p{Cc}]/gu, '')
    .replaceAll('。', '.')
    .toLowerCase()
    .replace(SPACED_DOT, '.')
}

function claimedHost(run: string, afterScheme: boolean): string {
  const labels = run.split('.')
  // 协议后面的就是主机名（IP、localhost）；别处要以字母后缀结尾才算域名，3.5、v1.0 不算
  let last = labels.length - 1
  while (last > 0 && !(labels[last - 1] !== '' && (afterScheme || SUFFIX.test(labels[last])))) {
    last -= 1
  }
  if (last === 0 && !afterScheme) return ''
  // 去掉两头的空标签。用正则去结尾的点在长串点号上是平方级
  let end = afterScheme ? labels.length : last + 1
  while (end > 0 && labels[end - 1] === '') end -= 1
  let start = 0
  while (start < end && labels[start] === '') start += 1
  return labels.slice(start, end).join('.')
}

function claimedHosts(text: string): string[] {
  const hosts: string[] = []
  const run = new RegExp(RUN)
  for (let m = run.exec(text); m; m = run.exec(text)) {
    const host = claimedHost(m[2], m[1] !== undefined)
    if (!host) continue
    hosts.push(host)
    PATH.lastIndex = run.lastIndex
    if (PATH.test(text)) run.lastIndex = PATH.lastIndex
  }
  return hosts
}

const bare = (host: string) => host.replace(/\.$/, '').replace(/^www\.(?=.*\.)/, '')

export function textMatchesTarget(text: string, href: string): boolean {
  const normalized = normalize(text)
  const hosts = claimedHosts(normalized)
  // 写了协议或 www. 却认不出主机名，按对不上处理
  if (hosts.length === 0) return !ADDRESS.test(normalized)
  const target = bare(new URL(href).hostname)
  return hosts.every((host) => {
    const claimed = bare(host)
    // 形近字组成的域名看着像另一个网站，即使去向就是它，也要给出编码后的主机名
    return (
      /^[a-z\d.:[\]-]+$/.test(claimed) && (target === claimed || target.endsWith(`.${claimed}`))
    )
  })
}
