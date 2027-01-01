/** 纵轴上限：不小于最大值的 1、2、5×10^k，全是 0 时取 1 */
export function niceMax(max: number): number {
  for (let unit = 1; ; unit *= 10) {
    for (const step of [1, 2, 5]) {
      if (step * unit >= max) return step * unit
    }
  }
}

/** 人数和次数没有小数：中间那条线只在整数时画 */
export function ticks(top: number): number[] {
  return top % 2 === 0 ? [0, top / 2, top] : [0, top]
}

export type HeatLevel = 0 | 1 | 2 | 3 | 4

export function heatLevel(n: number, max: number): HeatLevel {
  return n <= 0 ? 0 : (Math.ceil((n * 4) / max) as HeatLevel)
}

export function legendRanges(max: number) {
  return ([1, 2, 3, 4] as const)
    .map((level) => ({
      level,
      from: Math.floor(((level - 1) * max) / 4) + 1,
      to: Math.floor((level * max) / 4),
    }))
    .filter(({ from, to }) => from <= to)
}
