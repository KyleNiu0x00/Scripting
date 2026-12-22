/**
 * widget_view.tsx — 小组件视图
 *
 *   large  整月月历 + 月份水印（同参考图右侧，不含待办栏）
 *   medium 本周 + 下周（两周）
 *   small  今天 + 明日
 *   锁屏配件：今日班次 / 今明两天
 *
 * 组件接受可选的 family / size / now / shifts，方便在 App 内或脚本里渲染验证；
 * 真机小组件不传这些参数，默认读取 Widget.* 与 Storage。
 */

import {
  AccessoryWidgetBackground,
  HStack,
  Script,
  Spacer,
  Text,
  VStack,
  Widget,
  ZStack,
} from "scripting"

import { C } from "./theme"
import { buildMonthDays, buildRangeDays, GridMetrics, MonthGrid } from "./grid"
import { addDays, dateKey, loadShifts, monthStats, SHIFTS, SHIFT_MAP, ShiftDef, ShiftId } from "./shifts"
import { festivalOn, termOnDate, toLunar } from "./lunar"

const SCRIPT_NAME = "排班日历"
const WEEK_CN = ["日", "一", "二", "三", "四", "五", "六"]

function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), max)
}

function shiftAt(shifts: Record<string, ShiftId>, date: Date): ShiftDef | undefined {
  const id = shifts[dateKey(date)]
  return id ? SHIFT_MAP[id] : undefined
}

function lunarSubtitle(date: Date): string {
  const term = termOnDate(date)
  if (term) return term
  const lunar = toLunar(date)
  const fest = festivalOn(date, lunar)
  if (fest) return fest
  return `农历${lunar.monthName}${lunar.dayName}`
}

function runURL(): string | undefined {
  try {
    return Script.createRunURLScheme(SCRIPT_NAME)
  } catch {
    return undefined
  }
}

type Size = { width: number; height: number }

/**
 * 月份水印字号：按字符实际宽度估算，保证 1–12 月都完整显示不被裁。
 * 数字约 0.55em、汉字 1em；目标宽度为内宽的 88%，且不超过内宽的 52% 高。
 * （旧版固定 width*0.46，「12月」三字总宽超框，只剩「1」可见。）
 */
export function watermarkFont(width: number, innerPad: number, month: number): number {
  const innerW = width - innerPad * 2
  const emWidth = (month + 1 >= 10 ? 0.55 * 2 : 0.55) + 1
  return Math.floor(Math.min((innerW * 0.88) / emWidth, innerW * 0.52))
}

/**
 * 底部统计小字：色点 + 各班天数 + 已排进度。
 * 学参考图底部「今天·暂无待办」那条细栏：小字、弱色、一条分隔线，不抢月历。
 */
function StatsFooter({ now, shifts, font }: { now: Date; shifts: Record<string, ShiftId>; font: number }) {
  const { counts, done, days } = monthStats(shifts, now.getFullYear(), now.getMonth())
  return (
    <VStack spacing={7} frame={{ maxWidth: "infinity" }}>
      <VStack frame={{ maxWidth: "infinity", height: 1 }} background={{ style: C.separator, shape: { type: "rect", cornerRadius: 1 } }} />
      <HStack spacing={10} alignment="center" frame={{ maxWidth: "infinity" }}>
        {SHIFTS.map((def) => (
          <HStack key={def.id} spacing={3} alignment="center">
            <VStack frame={{ width: 6, height: 6 }} background={{ style: def.color, shape: "circle" }} />
            <Text font={font} foregroundStyle={C.textSub} lineLimit={1}>
              {`${def.name} ${counts[def.id]}天`}
            </Text>
          </HStack>
        ))}
        <Spacer minLength={2} />
        <Text font={font} fontWeight="medium" foregroundStyle={C.gold} lineLimit={1}>
          {`已排 ${done}/${days}`}
        </Text>
      </HStack>
    </VStack>
  )
}

/** 大号：整月月历 */
function LargeWidget({ now, shifts, size }: { now: Date; shifts: Record<string, ShiftId>; size: Size }) {
  const width = size.width || 354
  const height = size.height || 354

  const year = now.getFullYear()
  const month = now.getMonth()
  const cells = buildMonthDays(year, month, now, null, shifts)
  const rowCount = cells.length / 7

  // 参考右侧图重排：日期字号收小、胶囊变矮变窄、行列距拉开，整面透气
  const innerPad = clamp(Math.round(width * 0.045), 14, 18)
  const weekdayFont = clamp(Math.round(width * 0.034), 10, 12)
  const weekdayH = Math.round(weekdayFont * 1.7)
  const footerH = 30
  const gridH = height - innerPad * 2 - weekdayH - footerH - 6
  const rowHeight = Math.floor(gridH / rowCount) - 5
  const dayFont = clamp(Math.round(rowHeight * 0.36), 14, 20)

  const cellW = (width - innerPad * 2 - 5 * 6) / 7
  const metrics: GridMetrics = {
    rowHeight,
    dayFont,
    lunarFont: clamp(Math.round(dayFont * 0.42), 7, 9.5),
    pillFont: clamp(Math.round(rowHeight * 0.21), 9, 11),
    pillHeight: clamp(Math.round(rowHeight * 0.29), 15, 19),
    pillRadius: 6,
    cellRadius: 9,
    colGap: 5,
    rowGap: 5,
    weekdayFont,
    showLunar: true,
    // 底色范围约占格宽 84%（同参考图），文字四周留呼吸感，不贴边也不撑满
    pillWidth: Math.round(cellW * 0.84),
  }

  return (
    <VStack
      spacing={2}
      padding={{ horizontal: innerPad, vertical: innerPad }}
      frame={{ width, height }}
      background={{ style: C.card, shape: { type: "rect", cornerRadius: 22 } }}
      widgetURL={runURL()}
    >
      <ZStack frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
        {/* 月份水印（在网格后面，同参考图的大号淡字） */}
        <Text
          font={watermarkFont(width, innerPad, month)}
          fontWeight="bold"
          foregroundStyle={C.watermark}
          lineLimit={1}
        >
          {`${month + 1}月`}
        </Text>
        <MonthGrid cells={cells} metrics={metrics} />
      </ZStack>
      <StatsFooter now={now} shifts={shifts} font={10.5} />
    </VStack>
  )
}

/** 中号：本周 + 下周（周日起） */
function MediumWidget({ now, shifts, size }: { now: Date; shifts: Record<string, ShiftId>; size: Size }) {
  const width = size.width || 354
  const height = size.height || 155

  const weekStart = addDays(now, -now.getDay())
  const cells = buildRangeDays(weekStart, 14, now, null, shifts)

  const innerPad = clamp(Math.round(width * 0.03), 8, 12)
  const headerFont = clamp(Math.round(width * 0.04), 12, 15)
  const subFont = clamp(Math.round(headerFont - 3), 9, 11)
  const weekdayFont = clamp(Math.round(width * 0.03), 8, 10)
  const weekdayH = Math.round(weekdayFont * 1.6)
  const headerH = Math.round(headerFont * 1.5)
  const footerH = 26
  const gridH = height - innerPad * 2 - headerH - weekdayH - footerH - 8
  const rowHeight = Math.floor(gridH / 2) - 4
  const dayFont = clamp(Math.round(rowHeight * 0.36), 12, 16)

  const metrics: GridMetrics = {
    rowHeight,
    dayFont,
    lunarFont: clamp(Math.round(dayFont * 0.45), 6.5, 8.5),
    pillFont: clamp(Math.round(rowHeight * 0.23), 8.5, 10.5),
    pillHeight: clamp(Math.round(rowHeight * 0.3), 14, 17),
    pillRadius: 5,
    cellRadius: 8,
    colGap: 4,
    rowGap: 4,
    weekdayFont,
    showLunar: true,
    pillWidth: Math.round(((width - innerPad * 2 - 4 * 6) / 7) * 0.84),
  }

  return (
    <VStack
      spacing={2}
      padding={{ horizontal: innerPad, vertical: innerPad }}
      frame={{ width, height }}
      background={{ style: C.card, shape: { type: "rect", cornerRadius: 22 } }}
      widgetURL={runURL()}
    >
      <HStack alignment="firstTextBaseline" spacing={6}>
        <Text font={headerFont} fontWeight="bold" foregroundStyle={C.text} lineLimit={1}>
          {`${now.getMonth() + 1}月`}
        </Text>
        <Text font={subFont} foregroundStyle={C.textSub} lineLimit={1}>
          {lunarSubtitle(now)}
        </Text>
        <Spacer minLength={4} />
        <Text font={subFont} fontWeight="medium" foregroundStyle={C.textSub} lineLimit={1}>
          {`周${WEEK_CN[now.getDay()]}`}
        </Text>
      </HStack>
      <MonthGrid cells={cells} metrics={metrics} />
      <StatsFooter now={now} shifts={shifts} font={9.5} />
    </VStack>
  )
}

/** 小号：今天 + 明日 */
function SmallWidget({ now, shifts, size }: { now: Date; shifts: Record<string, ShiftId>; size: Size }) {
  const width = size.width || 155
  const height = size.height || 155
  const pad = clamp(Math.round(width * 0.08), 11, 14)

  const todayShift = shiftAt(shifts, now)
  const tomorrow = addDays(now, 1)
  const tomorrowShift = shiftAt(shifts, tomorrow)
  const sub = lunarSubtitle(now)

  return (
    <VStack
      alignment="leading"
      spacing={2}
      padding={pad}
      frame={{ width, height }}
      background={{ style: C.card, shape: { type: "rect", cornerRadius: 22 } }}
      widgetURL={runURL()}
    >
      <HStack alignment="firstTextBaseline" spacing={4}>
        <Text font={clamp(Math.round(width * 0.1), 14, 17)} fontWeight="bold" foregroundStyle={C.text} lineLimit={1}>
          {`${now.getMonth() + 1}月${now.getDate()}日`}
        </Text>
        <Spacer minLength={2} />
        <Text font={clamp(Math.round(width * 0.065), 10, 12)} foregroundStyle={C.textSub} lineLimit={1}>
          {`周${WEEK_CN[now.getDay()]}`}
        </Text>
      </HStack>

      <Text font={clamp(Math.round(width * 0.06), 9, 11)} foregroundStyle={C.textSub} lineLimit={1} minScaleFactor={0.8}>
        {sub}
      </Text>

      <Spacer minLength={4} />

      {todayShift ? (
        <VStack
          frame={{ maxWidth: "infinity", height: clamp(Math.round(height * 0.22), 28, 38) }}
          background={{ style: todayShift.color, shape: { type: "rect", cornerRadius: 9 } }}
        >
          <Text
            font={clamp(Math.round(width * 0.11), 15, 19)}
            fontWeight="bold"
            foregroundStyle="white"
            lineLimit={1}
            frame={{ maxWidth: "infinity" }}
            multilineTextAlignment="center"
          >
            {todayShift.name}
          </Text>
        </VStack>
      ) : (
        <VStack
          frame={{ maxWidth: "infinity", height: clamp(Math.round(height * 0.22), 28, 38) }}
          background={{ style: C.plainBtnBg, shape: { type: "rect", cornerRadius: 9 } }}
        >
          <Text
            font={clamp(Math.round(width * 0.085), 12, 15)}
            fontWeight="medium"
            foregroundStyle={C.textSub}
            lineLimit={1}
            frame={{ maxWidth: "infinity" }}
            multilineTextAlignment="center"
          >
            今日未排班
          </Text>
        </VStack>
      )}

      <Spacer minLength={4} />

      <HStack alignment="center" spacing={4}>
        <Text font={clamp(Math.round(width * 0.06), 9, 11)} foregroundStyle={C.textSub} lineLimit={1}>
          {`明日 ${tomorrow.getMonth() + 1}/${tomorrow.getDate()}`}
        </Text>
        <Spacer minLength={2} />
        <Text
          font={clamp(Math.round(width * 0.06), 9, 11)}
          fontWeight="bold"
          foregroundStyle={tomorrowShift ? tomorrowShift.color : C.textSub}
          lineLimit={1}
        >
          {tomorrowShift ? tomorrowShift.name : "未排班"}
        </Text>
      </HStack>

      <Text font={9} foregroundStyle={C.textSub} lineLimit={1} minScaleFactor={0.75} padding={{ top: 5 }}>
        {(() => {
          const { counts } = monthStats(shifts, now.getFullYear(), now.getMonth())
          return `本月 白${counts.day} · 中${counts.mid} · 夜${counts.night} · 休${counts.rest}`
        })()}
      </Text>
    </VStack>
  )
}

/* ---------------- 锁屏配件 ---------------- */

function AccessoryCircular({ now, shifts }: { now: Date; shifts: Record<string, ShiftId> }) {
  const s = shiftAt(shifts, now)
  return (
    <ZStack>
      <AccessoryWidgetBackground />
      <VStack alignment="center" spacing={0}>
        <Text font={13} fontWeight="bold" lineLimit={1}>
          {s ? s.name : "—"}
        </Text>
        <Text font={9} foregroundStyle="secondaryLabel" lineLimit={1}>
          {`${now.getMonth() + 1}/${now.getDate()}`}
        </Text>
      </VStack>
    </ZStack>
  )
}

function AccessoryInline({ now, shifts }: { now: Date; shifts: Record<string, ShiftId> }) {
  const s = shiftAt(shifts, now)
  return <Text font={12} lineLimit={1}>{`今日${s ? s.name : "未排班"}`}</Text>
}

function AccessoryRectangular({ now, shifts }: { now: Date; shifts: Record<string, ShiftId> }) {
  const s = shiftAt(shifts, now)
  const t = shiftAt(shifts, addDays(now, 1))
  return (
    <ZStack>
      <AccessoryWidgetBackground />
      <VStack alignment="leading" spacing={2}>
        <Text font={13} fontWeight="bold" lineLimit={1}>
          {`今日 ${s ? s.name : "未排班"}`}
        </Text>
        <Text font={11} foregroundStyle="secondaryLabel" lineLimit={1}>
          {`明日 ${t ? t.name : "未排班"} · ${now.getMonth() + 1}月${now.getDate()}日 周${WEEK_CN[now.getDay()]}`}
        </Text>
      </VStack>
    </ZStack>
  )
}

export type WidgetRenderProps = {
  family?: string
  size?: Size
  now?: Date
  shifts?: Record<string, ShiftId>
}

/** 按 Widget.family 分发 */
export function ShiftCalendarWidget(props: WidgetRenderProps = {}) {
  const now = props.now ?? new Date()
  const shifts = props.shifts ?? loadShifts()
  const family = props.family ?? Widget.family
  const display = Widget.displaySize
  const size: Size = props.size ?? { width: display?.width ?? 0, height: display?.height ?? 0 }

  if (family === "accessoryCircular") return <AccessoryCircular now={now} shifts={shifts} />
  if (family === "accessoryInline") return <AccessoryInline now={now} shifts={shifts} />
  if (family === "accessoryRectangular") return <AccessoryRectangular now={now} shifts={shifts} />
  if (family === "systemSmall") return <SmallWidget now={now} shifts={shifts} size={size} />
  if (family === "systemMedium") return <MediumWidget now={now} shifts={shifts} size={size} />
  return <LargeWidget now={now} shifts={shifts} size={size} />
}
