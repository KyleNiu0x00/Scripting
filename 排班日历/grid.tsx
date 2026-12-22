/**
 * grid.tsx — 月历网格（页面与小组件共用）
 *
 * 每个日期格：大号公历日（两位数）+ 右侧竖排农历/节气/节日 + 下方班次胶囊；
 * 今天 / 选中日期带圆角高亮框。
 */

import { HStack, RoundedRectangle, Spacer, Text, VStack } from "scripting"
import type { DynamicShapeStyle } from "scripting"

import { C } from "./theme"
import { festivalOn, termOnDate, toLunar } from "./lunar"
import { dateKey, SHIFT_MAP, ShiftDef, ShiftId } from "./shifts"

export const WEEK_LABELS = ["日", "一", "二", "三", "四", "五", "六"]

export type DayCell = {
  date: Date
  key: string
  dayNum: number
  inMonth: boolean
  isToday: boolean
  isSelected: boolean
  /** 竖排小字（2 个字，用 \n 分行） */
  lunarChars: string
  /** 节气 / 节日 → 高亮色 */
  lunarHi: boolean
  shift?: ShiftDef
}

export type GridMetrics = {
  rowHeight: number
  dayFont: number
  lunarFont: number
  pillFont: number
  pillHeight: number
  pillRadius: number
  cellRadius: number
  colGap: number
  rowGap: number
  weekdayFont: number
  showLunar: boolean
  /** 班次胶囊固定宽度（小组件用；不传则撑满格子，页面走这条） */
  pillWidth?: number
}

/** 某天的竖排小字：节气 > 节日 > 农历日（初一显示月份名） */
export function lunarCharsOf(date: Date): { text: string; hi: boolean } {
  const term = termOnDate(date)
  if (term) return { text: term.slice(0, 2).split("").join("\n"), hi: true }

  const lunar = toLunar(date)
  const festival = festivalOn(date, lunar)
  if (festival) return { text: festival.slice(0, 2).split("").join("\n"), hi: true }

  const label = lunar.label.length > 2 ? lunar.label.slice(0, 2) : lunar.label
  return { text: label.split("").join("\n"), hi: false }
}

function makeCell(
  d: Date,
  inMonth: boolean,
  todayKey: string,
  selectedKey: string | null,
  shifts: Record<string, ShiftId>,
): DayCell {
  const k = dateKey(d)
  const l = lunarCharsOf(d)
  const id = shifts[k]
  return {
    date: d,
    key: k,
    dayNum: d.getDate(),
    inMonth,
    isToday: k === todayKey,
    isSelected: selectedKey === k,
    lunarChars: l.text,
    lunarHi: l.hi,
    shift: id ? SHIFT_MAP[id] : undefined,
  }
}

/** 整月网格（周日起点，5 或 6 行） */
export function buildMonthDays(
  year: number,
  month: number,
  today: Date,
  selectedKey: string | null,
  shifts: Record<string, ShiftId>,
): DayCell[] {
  const first = new Date(year, month, 1)
  const offset = first.getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const rows = Math.ceil((offset + daysInMonth) / 7)
  const start = new Date(year, month, 1 - offset)
  const todayKey = dateKey(today)
  const cells: DayCell[] = []
  for (let i = 0; i < rows * 7; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
    cells.push(makeCell(d, d.getMonth() === month && d.getFullYear() === year, todayKey, selectedKey, shifts))
  }
  return cells
}

/** 从 start 起连续 count 天（中号小组件：本周 + 下周） */
export function buildRangeDays(
  start: Date,
  count: number,
  today: Date,
  selectedKey: string | null,
  shifts: Record<string, ShiftId>,
): DayCell[] {
  const todayKey = dateKey(today)
  const cells: DayCell[] = []
  for (let i = 0; i < count; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
    cells.push(makeCell(d, true, todayKey, selectedKey, shifts))
  }
  return cells
}

function WeekdayHeader({ metrics }: { metrics: GridMetrics }) {
  return (
    <HStack spacing={metrics.colGap} frame={{ maxWidth: "infinity" }}>
      {WEEK_LABELS.map((w, i) => (
        <VStack key={i} spacing={0} frame={{ maxWidth: "infinity" }}>
          <Text
            font={metrics.weekdayFont}
            fontWeight="medium"
            foregroundStyle={i === 0 || i === 6 ? C.weekend : C.textSub}
            frame={{ maxWidth: "infinity" }}
            multilineTextAlignment="center"
            lineLimit={1}
          >
            {w}
          </Text>
        </VStack>
      ))}
    </HStack>
  )
}

function DayCellView({
  cell,
  metrics,
  onTap,
}: {
  cell: DayCell
  metrics: GridMetrics
  onTap?: (cell: DayCell) => void
}) {
  const m = metrics
  const dimmed = !cell.inMonth

  const bg: DynamicShapeStyle | undefined = cell.isSelected
    ? C.selectedBg
    : cell.isToday
      ? C.todayBg
      : undefined
  const borderColor: DynamicShapeStyle | undefined = cell.isSelected
    ? C.selectedBorder
    : cell.isToday
      ? C.todayBorder
      : undefined

  return (
    <VStack
      spacing={0}
      frame={{ maxWidth: "infinity", height: m.rowHeight }}
      onTapGesture={onTap ? () => onTap(cell) : undefined}
    >
      <VStack
        spacing={0}
        padding={{ horizontal: 1, vertical: 3 }}
        frame={{ maxWidth: "infinity", height: m.rowHeight }}
        background={bg ? { style: bg, shape: { type: "rect", cornerRadius: m.cellRadius } } : undefined}
        overlay={
          borderColor
            ? <RoundedRectangle cornerRadius={m.cellRadius} stroke={{ shapeStyle: borderColor, strokeStyle: { lineWidth: 1.5 } }} />
            : undefined
        }
      >
        <HStack spacing={1} alignment="top" frame={{ maxWidth: "infinity" }}>
          <Spacer minLength={0} />
          <Text
            font={m.dayFont}
            fontWeight={cell.isToday || cell.isSelected ? "bold" : "medium"}
            foregroundStyle={dimmed ? C.textDim : C.text}
            lineLimit={1}
            minScaleFactor={0.7}
          >
            {cell.dayNum < 10 ? `0${cell.dayNum}` : `${cell.dayNum}`}
          </Text>
          {m.showLunar ? (
            <Text
              font={m.lunarFont}
              lineSpacing={-1}
              multilineTextAlignment="center"
              lineLimit={2}
              foregroundStyle={dimmed ? C.textDim : cell.lunarHi ? C.lunarHi : C.textSub}
            >
              {cell.lunarChars}
            </Text>
          ) : null}
          <Spacer minLength={0} />
        </HStack>

        <Spacer minLength={0} />

        {cell.shift ? (
          <VStack
            frame={{ maxWidth: "infinity", height: m.pillHeight }}
          >
            <Text
              font={m.pillFont}
              frame={m.pillWidth ? { width: m.pillWidth, height: m.pillHeight } : { maxWidth: "infinity", height: m.pillHeight }}
              background={{ style: cell.shift.color, shape: { type: "rect", cornerRadius: m.pillRadius } }}
              fontWeight="bold"
              foregroundStyle="white"
              lineLimit={1}
              multilineTextAlignment="center"
            >
              {cell.shift.name}
            </Text>
          </VStack>
        ) : null}
      </VStack>
    </VStack>
  )
}

/** 日历网格：星期表头 + 若干行日期 */
export function MonthGrid({
  cells,
  metrics,
  onTap,
}: {
  cells: DayCell[]
  metrics: GridMetrics
  onTap?: (cell: DayCell) => void
}) {
  const rows: DayCell[][] = []
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7))

  return (
    <VStack spacing={metrics.rowGap} frame={{ maxWidth: "infinity" }}>
      <WeekdayHeader metrics={metrics} />
      {rows.map((row, ri) => (
        <HStack key={ri} spacing={metrics.colGap} frame={{ maxWidth: "infinity" }}>
          {row.map((cell) => (
            <DayCellView key={cell.key} cell={cell} metrics={metrics} onTap={onTap} />
          ))}
        </HStack>
      ))}
    </VStack>
  )
}
