import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BarList } from './BarList'
import { HeatMap } from './HeatMap'
import { LineChart } from './LineChart'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const POINTS = [
  { date: '2026-12-29', value: 4 },
  { date: '2026-12-30', value: 6 },
  { date: '2026-12-31', value: 9 },
]
const line = (points = POINTS) =>
  render(
    <LineChart title="秘书：每天多少人用" points={points} unit="人" empty="还没有可以画的一天" />,
  )
const readout = () => document.querySelector('[aria-live="polite"]')!
const rowsOf = (table: HTMLElement) =>
  within(table)
    .getAllByRole('row')
    .map((row) => [...row.children].map((cell) => cell.textContent))
const noNaN = () => expect(document.body.innerHTML).not.toContain('NaN')

describe('图表不靠颜色和鼠标也能读到数值：折线', () => {
  it('一个停靠点，左右键和 Home、End 移动，读数行跟着变', async () => {
    line()
    await userEvent.tab()
    expect(screen.getByRole('group', { name: /秘书：每天多少人用/ })).toHaveFocus()
    expect(readout()).toHaveTextContent('12 月 31 日：9 人')
    await userEvent.keyboard('{ArrowLeft}')
    expect(readout()).toHaveTextContent('12 月 30 日：6 人')
    await userEvent.keyboard('{Home}')
    expect(readout()).toHaveTextContent('12 月 29 日：4 人')
    await userEvent.keyboard('{ArrowLeft}')
    expect(readout()).toHaveTextContent('12 月 29 日：4 人')
    await userEvent.keyboard('{End}')
    expect(readout()).toHaveTextContent('12 月 31 日：9 人')
  })

  it('指针按下给同一读数', () => {
    line()
    const plot = screen.getByRole('group', { name: /秘书/ })
    vi.spyOn(plot, 'getBoundingClientRect').mockReturnValue({ left: 10, width: 100 } as DOMRect)
    fireEvent(plot, new MouseEvent('pointerdown', { bubbles: true, clientX: 61 }))
    expect(readout()).toHaveTextContent('12 月 30 日：6 人')
  })

  it('表格的数和输入一致', async () => {
    line()
    await userEvent.click(screen.getByText('看表格'))
    expect(rowsOf(screen.getByRole('table'))).toEqual([
      ['日期', '人'],
      ['2026-12-29', '4'],
      ['2026-12-30', '6'],
      ['2026-12-31', '9'],
    ])
  })

  it('只有一天且为 0：一个点在 0 线上，旁边写 0', () => {
    line([{ date: '2026-12-31', value: 0 }])
    noNaN()
    const dot = document.querySelector('[data-dot="last"]')!
    expect(dot.getAttribute('d')).toBe('M50 100h0')
    expect(screen.getByTestId('last-value')).toHaveTextContent('0')
    expect(screen.getAllByText('12-31', { selector: 'span' })).toHaveLength(1)
  })

  it('一天都没有：一句话，不画坐标和表格', () => {
    line([])
    expect(screen.getByText('还没有可以画的一天')).toBeInTheDocument()
    expect(document.querySelector('svg')).toBeNull()
    expect(screen.queryByRole('table', { hidden: true })).toBeNull()
  })
})

describe('横条', () => {
  it('数值写在旁边，表格一致；全是 0 时条长 0', () => {
    render(
      <BarList
        title="读得最多"
        unit="阅读"
        empty="没有"
        rows={[
          { label: '第一篇', value: 0 },
          { label: '<img src=x>', value: 0 },
        ]}
      />,
    )
    noNaN()
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('第一篇0 阅读')
    expect(items[1]).toHaveTextContent('<img src=x>')
    expect(document.querySelector('img')).toBeNull()
    expect(items[0].querySelector('i')!.style.width).toBe('0%')
    expect(rowsOf(screen.getByRole('table', { hidden: true }))[1]).toEqual(['第一篇', '0'])
  })

  it('最大的一条占满，其余按比例', () => {
    render(
      <BarList
        title="常做"
        unit="人"
        empty="没有"
        rows={[
          { label: '聊天', value: 12 },
          { label: '看日历', value: 3 },
        ]}
      />,
    )
    const widths = screen.getAllByRole('listitem').map((li) => li.querySelector('i')!.style.width)
    expect(widths).toEqual(['100%', '25%'])
  })

  it('没有记录时一句话', () => {
    render(<BarList title="常做" unit="人" empty="这段时间没有使用记录" rows={[]} />)
    expect(screen.getByText('这段时间没有使用记录')).toBeInTheDocument()
    expect(screen.queryByRole('list')).toBeNull()
  })
})

const CELLS = [
  { weekday: 1, hour: 8, users: 8 },
  { weekday: 2, hour: 9, users: 1 },
]
const heat = (cells = CELLS) =>
  render(<HeatMap title="秘书：大家几点在用" cells={cells} empty="这段时间没有使用记录" />)

describe('图表不靠颜色和鼠标也能读到数值：格子图', () => {
  it('方向键逐格移动，读数写星期、钟点和人数', async () => {
    heat()
    await userEvent.tab()
    expect(readout()).toHaveTextContent('周一 0 点：0 人')
    await userEvent.keyboard('{ArrowRight>8/}')
    expect(readout()).toHaveTextContent('周一 8 点：8 人')
    await userEvent.keyboard('{ArrowDown}{ArrowRight}')
    expect(readout()).toHaveTextContent('周二 9 点：1 人')
    await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowLeft>30/}')
    expect(readout()).toHaveTextContent('周一 0 点：0 人')
  })

  it('指针按在格子上给读数', () => {
    heat()
    fireEvent(
      document.querySelector('[data-cell="1-8"]')!,
      new MouseEvent('pointerdown', { bubbles: true }),
    )
    expect(readout()).toHaveTextContent('周一 8 点：8 人')
  })

  it('168 格按人数分档，图例写区间', () => {
    heat()
    expect(document.querySelectorAll('[data-cell]')).toHaveLength(168)
    expect(document.querySelector('[data-cell="1-8"]')).toHaveAttribute('data-level', '4')
    expect(document.querySelector('[data-cell="2-9"]')).toHaveAttribute('data-level', '1')
    expect(document.querySelector('[data-cell="7-23"]')).toHaveAttribute('data-level', '0')
    expect(screen.getByRole('list', { name: '图例' })).toHaveTextContent(
      '0 人1–2 人3–4 人5–6 人7–8 人',
    )
  })

  it('表格是七天乘二十四小时', () => {
    heat()
    const rows = rowsOf(screen.getByRole('table', { hidden: true }))
    expect(rows).toHaveLength(8)
    expect(rows[0]).toHaveLength(25)
    expect(rows[1][0]).toBe('周一')
    expect(rows[1][9]).toBe('8')
  })

  it('没有记录时一句话，不画格子', () => {
    heat([])
    expect(screen.getByText('这段时间没有使用记录')).toBeInTheDocument()
    expect(document.querySelector('[data-cell]')).toBeNull()
  })
})
