import { describe, expect, it } from 'vitest'
import { heatLevel, legendRanges, niceMax, ticks } from './scale'

describe('图表在数据很少时照样看得懂：刻度与分档', () => {
  it.each([
    [0, 1],
    [1, 1],
    [2, 2],
    [3, 5],
    [9, 10],
    [11, 20],
    [68, 100],
    [201, 500],
  ])('niceMax(%i) = %i', (max, nice) => {
    expect(niceMax(max)).toBe(nice)
  })

  it('刻度不出现小数', () => {
    expect(ticks(1)).toEqual([0, 1])
    expect(ticks(5)).toEqual([0, 5])
    expect(ticks(10)).toEqual([0, 5, 10])
  })

  it('有人的格子至少是第一档，最多的是第四档', () => {
    expect(heatLevel(0, 1)).toBe(0)
    expect(heatLevel(1, 1)).toBe(4)
    expect(heatLevel(1, 100)).toBe(1)
    expect(heatLevel(26, 100)).toBe(2)
    expect(heatLevel(100, 100)).toBe(4)
  })

  it('图例写各档的人数区间，没有整数落进的档不列', () => {
    expect(legendRanges(1)).toEqual([{ level: 4, from: 1, to: 1 }])
    expect(legendRanges(8)).toEqual([
      { level: 1, from: 1, to: 2 },
      { level: 2, from: 3, to: 4 },
      { level: 3, from: 5, to: 6 },
      { level: 4, from: 7, to: 8 },
    ])
  })
})
