/**
 * page.tsx — 排班日历主页面
 *
 * 1. 月历显示公历 + 农历 / 二十四节气 / 节日
 * 2. 右上角铅笔进入编辑：点选日期 → 点下方班次即可排班，选班后自动跳下一天
 *    （最多到本月月底）；支持周期轮班。左上角菜单打开月份抽屉（drawer.tsx）
 * 3. 与小组件共用同一份数据，改完立即刷新小组件
 * 4. 全部配色用 DynamicShapeStyle，自动跟随系统深浅色
 */

import {
  Button,
  GeometryReader,
  HStack,
  Image,
  RoundedRectangle,
  Spacer,
  Text,
  VStack,
  ZStack,
  useEffect,
  useMemo,
  useRef,
  useState,
  Widget,
} from "scripting"

import { C } from "./theme"

// Data / DocumentPicker / FileManager 是 Scripting 全局对象，不能从 "scripting" 导入
// （导入得到 undefined，调用即抛错——1.4.1 备份失败的真因）
declare const Data: any
declare const DocumentPicker: any
declare const FileManager: any
import { MonthDrawer } from "./drawer"
import { buildMonthDays, DayCell, GridMetrics, MonthGrid } from "./grid"
import { applyPattern, backupFileName, countsByMonth, dateKey, daysInMonth, fromKey, loadShifts, logShift, monthStats, nextSelectionKey, parseBackup, serializeBackup, swipeMonthDelta, saveShifts, SHIFTS, SHIFT_MAP, ShiftId } from "./shifts"
import { toLunar, WEEKDAY_CN } from "./lunar"

const MONTH_CN = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"]

/** 页面月历尺寸：按可用高度自适应，保持与参考图一致的比例 */
function appMetrics(rowHeight: number): GridMetrics {
  const dayFont = Math.min(Math.max(Math.round(rowHeight * 0.32), 15), 22)
  return {
    rowHeight,
    dayFont,
    lunarFont: Math.min(Math.max(Math.round(dayFont * 0.42), 8), 10),
    pillFont: Math.min(Math.max(Math.round(rowHeight * 0.18), 10), 13),
    pillHeight: Math.min(Math.max(Math.round(rowHeight * 0.3), 16), 22),
    pillRadius: 5,
    cellRadius: 10,
    colGap: 4,
    rowGap: 4,
    weekdayFont: 13,
    showLunar: true,
  }
}

/** 小型文字按钮（带底色） */
function ChipButton({
  icon,
  label,
  tint,
  bg,
  action,
}: {
  icon?: string
  label: string
  tint: any
  bg: any
  action: () => void
}) {
  return (
    <Button action={action}>
      <HStack
        spacing={4}
        padding={{ horizontal: 12, vertical: 7 }}
        background={{ style: bg, shape: { type: "rect", cornerRadius: 8 } }}
      >
        {icon ? <Image systemName={icon} font={12} fontWeight="semibold" foregroundStyle={tint} /> : null}
        <Text font={13} fontWeight="semibold" foregroundStyle={tint} lineLimit={1}>
          {label}
        </Text>
      </HStack>
    </Button>
  )
}

export default function CalendarPage(
  props: { initialShifts?: Record<string, ShiftId>; initialEditing?: boolean } = {},
) {
  const [now, setNow] = useState<Date>(() => new Date())
  const [viewYear, setViewYear] = useState<number>(() => new Date().getFullYear())
  const [viewMonth, setViewMonth] = useState<number>(() => new Date().getMonth())
  const [shifts, setShifts] = useState<Record<string, ShiftId>>(() => props.initialShifts ?? loadShifts())
  const [editing, setEditing] = useState(!!props.initialEditing)
  const [selectedKey, setSelectedKey] = useState<string>(() => dateKey(new Date()))
  const [cycleMode, setCycleMode] = useState(false)
  const [cyclePattern, setCyclePattern] = useState<ShiftId[]>(["day", "mid", "mid", "rest"])
  const [moreOpen, setMoreOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [backupStatus, setBackupStatus] = useState("")
  const [confirmRestore, setConfirmRestore] = useState(false)
  const pendingRestoreRef = useRef<Record<string, ShiftId> | null>(null)
  const [confirmClearMonth, setConfirmClearMonth] = useState(false)
  const [confirmClearAll, setConfirmClearAll] = useState(false)
  const [confirmCycle, setConfirmCycle] = useState(false)
  // 连续快速点班次时，闭包里的 shifts/selectedKey 可能还没刷新；
  // 用 ref 镜像最新值，保证连点不丢、不跳错天（自动跳下一天的核心路径）
  const shiftsRef = useRef(shifts)
  const selectedRef = useRef(selectedKey)

  // 页面一直开着跨过零点时，自动更新“今天”
  useEffect(() => {
    const timer = setInterval(() => {
      const d = new Date()
      setNow((prev) => (dateKey(prev) === dateKey(d) ? prev : d))
    }, 30 * 1000)
    return () => clearInterval(timer)
  }, [])

  function commit(next: Record<string, ShiftId>) {
    shiftsRef.current = next
    setShifts(next)
    saveShifts(next)
    Widget.reloadAll()
  }

  function selectKey(key: string) {
    selectedRef.current = key
    setSelectedKey(key)
  }

  /**
   * 给选中日排班，并自动跳到下一天，方便连续排一整月；
   * 最多跳到本月月底，月底排完停在月底，不跨到下个月。
   */
  function setShiftFor(id: ShiftId) {
    const key = selectedRef.current
    commit({ ...shiftsRef.current, [key]: id })
    setConfirmClearMonth(false)
    setConfirmClearAll(false)
    const nextKey = nextSelectionKey(key)
    if (nextKey) {
      selectKey(nextKey)
      logShift("set+advance", `${key}=${id} -> ${nextKey}`)
    } else {
      logShift("set+month-end", `${key}=${id}`)
    }
  }

  function clearDay(key: string) {
    if (!shiftsRef.current[key]) return
    const next = { ...shiftsRef.current }
    delete next[key]
    commit(next)
    logShift("clear-day", key)
  }

  function shiftMonth(delta: number) {
    const d = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(d.getFullYear())
    setViewMonth(d.getMonth())
    setConfirmClearMonth(false)
    setConfirmClearAll(false)
    // 选中日跟随到新月份（同号钳制；回到本月则落在今天），
    // 避免编辑态选的还是上个月的日期、排班排错月
    const isCurrent = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
    if (isCurrent) {
      selectKey(dateKey(now))
    } else {
      const day = Math.min(fromKey(selectedRef.current).getDate(), daysInMonth(d.getFullYear(), d.getMonth()))
      selectKey(dateKey(new Date(d.getFullYear(), d.getMonth(), day)))
    }
  }

  /** 抽屉选月份：跳到该月，选中日落在同号（月底钳制）或今天 */
  function pickMonth(month: number) {
    setViewMonth(month)
    setDrawerOpen(false)
    setConfirmClearMonth(false)
    setConfirmClearAll(false)
    const isCurrent = viewYear === now.getFullYear() && month === now.getMonth()
    if (isCurrent) {
      selectKey(dateKey(now))
    } else {
      const lastDay = new Date(viewYear, month + 1, 0).getDate()
      const day = Math.min(fromKey(selectedRef.current).getDate(), lastDay)
      selectKey(dateKey(new Date(viewYear, month, day)))
    }
  }

  /** 备份：导出 JSON 文件到「文件」App，用户自己选保存位置 */
  async function backupToFile() {
    try {
      const today = dateKey(new Date())
      const text = serializeBackup(shiftsRef.current, today)
      const data = Data.fromString(text)
      if (!data) throw new Error("encode")
      const result = await DocumentPicker.exportFiles({
        files: [{ data, name: backupFileName(today) }],
      })
      if (result && result.length > 0) {
        setBackupStatus(`已备份 ${Object.keys(shiftsRef.current).length} 天到 ${backupFileName(today)}`)
        logShift("backup-file", `${Object.keys(shiftsRef.current).length} days`)
      } else {
        setBackupStatus("已取消备份")
      }
      setConfirmRestore(false)
      pendingRestoreRef.current = null
    } catch (e) {
      setBackupStatus(`备份失败：${(e as any)?.message ?? e}`)
    }
  }

  /**
   * 还原：选 JSON 文件 → 校验 → 两段确认覆盖。
   * 第一次点选文件并校验，第二次点「确认还原」才真正替换。
   */
  async function restoreFromFile() {
    if (confirmRestore && pendingRestoreRef.current) {
      const shifts = pendingRestoreRef.current
      commit(shifts)
      pendingRestoreRef.current = null
      setConfirmRestore(false)
      setBackupStatus(`已还原 ${Object.keys(shifts).length} 天排班`)
      logShift("restore-file", `${Object.keys(shifts).length} days`)
      return
    }
    try {
      const paths = await DocumentPicker.pickFiles({ types: ["public.json"] })
      if (!paths || paths.length === 0) {
        setBackupStatus("已取消还原")
        return
      }
      const text = await FileManager.readAsString(paths[0])
      const parsed = parseBackup(text)
      if (!parsed.ok) {
        setBackupStatus(parsed.error)
        pendingRestoreRef.current = null
        setConfirmRestore(false)
        return
      }
      pendingRestoreRef.current = parsed.shifts
      setConfirmRestore(true)
      setBackupStatus(`备份含 ${parsed.count} 天排班，再点「确认还原」覆盖现有排班`)
    } catch (e) {
      setBackupStatus(`还原失败：${(e as any)?.message ?? e}`)
      pendingRestoreRef.current = null
      setConfirmRestore(false)
    }
  }

  function goToday() {
    const d = new Date()
    setNow(d)
    setViewYear(d.getFullYear())
    setViewMonth(d.getMonth())
    selectKey(dateKey(d))
  }

  function defaultSelection(): string {
    const isCurrent = viewYear === now.getFullYear() && viewMonth === now.getMonth()
    return isCurrent ? dateKey(now) : dateKey(new Date(viewYear, viewMonth, 1))
  }

  function toggleEdit() {
    if (editing) {
      setEditing(false)
      setCycleMode(false)
      setMoreOpen(false)
      setConfirmClearMonth(false)
      setConfirmClearAll(false)
      setConfirmCycle(false)
      return
    }
    selectKey(defaultSelection())
    setEditing(true)
  }

  function closeEdit() {
    setEditing(false)
    setCycleMode(false)
    setMoreOpen(false)
    setConfirmClearMonth(false)
    setConfirmClearAll(false)
    setConfirmCycle(false)
  }

  function startCycle() {
    if (!editing) {
      selectKey(defaultSelection())
      setEditing(true)
    }
    setMoreOpen(false)
    setCycleMode(true)
  }

  function onTapDay(cell: DayCell) {
    if (!editing) return
    setConfirmClearMonth(false)
    setConfirmClearAll(false)
    if (!cell.inMonth) {
      setViewYear(cell.date.getFullYear())
      setViewMonth(cell.date.getMonth())
    }
    selectKey(cell.key)
  }

  /** 清除本月：两段确认，防误触清掉一整月 */
  function clearMonth() {
    if (!confirmClearMonth) {
      setConfirmClearMonth(true)
      return
    }
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-`
    const next = { ...shiftsRef.current }
    let removed = 0
    for (const k of Object.keys(next)) {
      if (k.startsWith(prefix)) {
        delete next[k]
        removed++
      }
    }
    commit(next)
    setConfirmClearMonth(false)
    logShift("clear-month", `${prefix}* removed=${removed}`)
  }

  /** 清除全部：同样两段确认 */
  function clearAll() {
    if (!confirmClearAll) {
      setConfirmClearAll(true)
      return
    }
    commit({})
    setConfirmClearAll(false)
    setMoreOpen(false)
    logShift("clear-all", "done")
  }

  function cycleNext(index: number) {
    setCyclePattern((prev) => {
      const out = [...prev]
      const cur = SHIFTS.findIndex((s) => s.id === out[index])
      out[index] = SHIFTS[(cur + 1) % SHIFTS.length].id
      return out
    })
  }

  function addCycleStep() {
    setCyclePattern((prev) => (prev.length >= 8 ? prev : [...prev, "day"]))
  }

  function removeCycleStep() {
    setCyclePattern((prev) => (prev.length <= 1 ? prev : prev.slice(0, -1)))
  }

  /** 周期轮班会覆盖之后 180 天，两段确认防误触 */
  function applyCycle() {
    if (!confirmCycle) {
      setConfirmCycle(true)
      return
    }
    const start = fromKey(selectedRef.current)
    commit(applyPattern(shiftsRef.current, start, cyclePattern, 180))
    setCycleMode(false)
    setConfirmCycle(false)
    logShift("cycle", `from=${selectedRef.current} pattern=${cyclePattern.join(">")} days=180`)
  }

  const cells = useMemo(
    () => buildMonthDays(viewYear, viewMonth, now, editing ? selectedKey : null, shifts),
    [viewYear, viewMonth, now, editing, selectedKey, shifts],
  )

  const selectedDate = fromKey(selectedKey)
  const selectedShiftId = shifts[selectedKey]
  const selectedShift = selectedShiftId ? SHIFT_MAP[selectedShiftId] : undefined
  const selectedLunar = toLunar(selectedDate)

  // 本月统计（统计条）+ 全年各月已排天数（抽屉标注），与小组件共用 shifts.ts 实现
  const stats = monthStats(shifts, viewYear, viewMonth)
  const shiftCounts = stats.counts
  const doneInMonth = stats.done
  const monthDayCount = stats.days
  const drawerCounts = countsByMonth(shifts, viewYear)
  const selectedIsMonthEnd = nextSelectionKey(selectedKey) === null

  const shiftButtons = (
    <HStack spacing={8} frame={{ maxWidth: "infinity" }}>
      {SHIFTS.map((def) => (
        <Button key={def.id} action={() => setShiftFor(def.id)}>
          <VStack
            frame={{ maxWidth: "infinity", height: 48 }}
            background={{ style: def.color, shape: { type: "rect", cornerRadius: 12 } }}
            overlay={
              selectedShiftId === def.id
                ? <RoundedRectangle cornerRadius={12} stroke={{ shapeStyle: "white", strokeStyle: { lineWidth: 2.5 } }} />
                : undefined
            }
          >
            <Text
              font={15}
              fontWeight="bold"
              foregroundStyle="white"
              lineLimit={1}
              frame={{ maxWidth: "infinity" }}
              multilineTextAlignment="center"
            >
              {def.name}
            </Text>
          </VStack>
        </Button>
      ))}
    </HStack>
  )

  const editPanel = cycleMode ? (
    <VStack
      spacing={8}
      padding={{ horizontal: 14, top: 12, bottom: 12 }}
      frame={{ maxWidth: "infinity" }}
      background={{ style: C.panel, shape: { type: "rect", cornerRadius: 20 } }}
    >
      <HStack alignment="center">
        <Text font={16} fontWeight="bold" foregroundStyle={C.text}>周期轮班</Text>
        <Spacer minLength={4} />
        <Button action={() => { setCycleMode(false); setConfirmCycle(false) }}>
          <Text font={13} fontWeight="medium" foregroundStyle={C.textSub}>返回</Text>
        </Button>
      </HStack>

      <Text font={12} foregroundStyle={C.textSub} lineLimit={1} minScaleFactor={0.8}>
        {`从 ${selectedDate.getMonth() + 1}月${selectedDate.getDate()}日 起循环 · 点班次切换顺序`}
      </Text>

      <HStack spacing={6} frame={{ maxWidth: "infinity" }}>
        {cyclePattern.map((id, idx) => {
          const def = SHIFT_MAP[id]
          return (
            <Button key={idx} action={() => cycleNext(idx)}>
              <Text
                font={12}
                fontWeight="bold"
                foregroundStyle="white"
                lineLimit={1}
                padding={{ horizontal: 8, vertical: 6 }}
                background={{ style: def.color, shape: { type: "rect", cornerRadius: 6 } }}
              >
                {def.name}
              </Text>
            </Button>
          )
        })}
        <Spacer minLength={0} />
        <Button action={addCycleStep}>
          <VStack frame={{ width: 30, height: 30 }} background={{ style: C.plainBtnBg, shape: { type: "rect", cornerRadius: 6 } }}>
            <Image systemName="plus" font={13} fontWeight="semibold" foregroundStyle={C.plainBtnText} />
          </VStack>
        </Button>
        <Button action={removeCycleStep}>
          <VStack frame={{ width: 30, height: 30 }} background={{ style: C.plainBtnBg, shape: { type: "rect", cornerRadius: 6 } }}>
            <Image systemName="minus" font={13} fontWeight="semibold" foregroundStyle={C.plainBtnText} />
          </VStack>
        </Button>
      </HStack>

      <Button action={applyCycle}>
        <VStack
          frame={{ maxWidth: "infinity", height: 42 }}
          background={{ style: "#3AA8A2", shape: { type: "rect", cornerRadius: 8 } }}
        >
          <Text
            font={15}
            fontWeight="bold"
            foregroundStyle="white"
            lineLimit={1}
            frame={{ maxWidth: "infinity" }}
            multilineTextAlignment="center"
          >
            {confirmCycle ? "再点一次确认覆盖 180 天" : "应用（从所选日期起 180 天）"}
          </Text>
        </VStack>
      </Button>
    </VStack>
  ) : (
    <VStack
      spacing={8}
      padding={{ horizontal: 14, top: 12, bottom: 12 }}
      frame={{ maxWidth: "infinity" }}
      background={{ style: C.panel, shape: { type: "rect", cornerRadius: 20 } }}
    >
      {/* 第一行：周期轮班 / 清除本月 / 收起 */}
      <HStack spacing={8} alignment="center">
        <ChipButton icon="arrow.triangle.2.circlepath" label="周期轮班" tint={C.softBtnText} bg={C.softBtnBg} action={startCycle} />
        <ChipButton icon="trash" label={confirmClearMonth ? "再点确认清除" : "清除本月"} tint={C.softBtnText} bg={C.softBtnBg} action={clearMonth} />
        <Spacer minLength={4} />
        <Button action={closeEdit}>
          <Text font={13} fontWeight="medium" foregroundStyle={C.textSub} lineLimit={1}>收起 ⌄</Text>
        </Button>
      </HStack>

      <Text font={12} foregroundStyle={C.textSub} lineLimit={1} minScaleFactor={0.8}>
        {`已选 ${selectedDate.getMonth() + 1}月${selectedDate.getDate()}日 周${WEEKDAY_CN[selectedDate.getDay()]} · 农历${selectedLunar.label}${selectedShift ? " · " + selectedShift.name : " · 未排班"}${selectedIsMonthEnd ? " · 月底" : " · 选班后自动跳下一天"}`}
      </Text>

      {shiftButtons}

      {/* 第三行：清除该天 / 更多 */}
      <HStack spacing={8} alignment="center">
        <ChipButton icon="trash" label="清除该天" tint={C.plainBtnText} bg={C.plainBtnBg} action={() => clearDay(selectedKey)} />
        <ChipButton label={moreOpen ? "收起选项" : "更多"} tint={C.plainBtnText} bg={C.plainBtnBg} action={() => setMoreOpen((v) => !v)} />
      </HStack>

      {/* 更多选项（内嵌展开，避免模态弹窗） */}
      {moreOpen ? (
        <HStack spacing={8} alignment="center">
          <ChipButton icon="calendar" label="回到今天" tint={C.plainBtnText} bg={C.plainBtnBg} action={() => { goToday(); setMoreOpen(false) }} />
          <ChipButton icon="trash.fill" label={confirmClearAll ? "再点确认清除全部" : "清除全部"} tint={C.softBtnText} bg={C.softBtnBg} action={clearAll} />
        </HStack>
      ) : null}
    </VStack>
  )

  return (
    <ZStack frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
      {/* 背景 */}
      <VStack
        frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
        background={{ style: C.pageBg, shape: { type: "rect", cornerRadius: 0 } }}
        ignoresSafeArea={true}
      />

      {/* 内容（按可用高度自适应日历行高） */}
      <GeometryReader>
        {(proxy) => {
          const availH = proxy.size.height
          const headerH = 76
          const bottomH = editing ? (cycleMode ? 196 : moreOpen ? 242 : 196) : 34
          const rows = cells.length / 7
          const chromeH = 22 + 20 + 14 + 6 + 34 // 卡片内边距 + 星期行 + 底部留白 + 统计条
          const usable = availH - headerH - bottomH - chromeH
          const rowHeight = Math.min(Math.max(Math.floor(usable / rows) - 4, 36), 68)
          const metrics = appMetrics(rowHeight)

          return (
            <VStack spacing={0} alignment="center" frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
              {/* 顶部：菜单 / 年月标题 / 铅笔 */}
              <ZStack frame={{ maxWidth: "infinity" }} padding={{ horizontal: 14, top: 2, bottom: 10 }}>
                <VStack alignment="center" spacing={0}>
                  <Text font={13} fontWeight="bold" foregroundStyle={C.gold} lineLimit={1}>
                    {`${viewYear}`}
                  </Text>
                  <HStack alignment="center" spacing={6}>
                    <Button action={() => shiftMonth(-1)}>
                      <Image systemName="chevron.left" font={14} fontWeight="semibold" foregroundStyle={C.headerSub} frame={{ width: 28, height: 28 }} />
                    </Button>
                    <Text font={31} fontWeight="bold" fontDesign="serif" foregroundStyle={C.text} lineLimit={1}>
                      {`${MONTH_CN[viewMonth]}月`}
                    </Text>
                    <Button action={() => shiftMonth(1)}>
                      <Image systemName="chevron.right" font={14} fontWeight="semibold" foregroundStyle={C.headerSub} frame={{ width: 28, height: 28 }} />
                    </Button>
                  </HStack>
                </VStack>

                <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                  <Button action={() => setDrawerOpen(true)}>
                    <Image systemName="line.3.horizontal" font={19} fontWeight="semibold" foregroundStyle={C.headerIcon} frame={{ width: 36, height: 36 }} />
                  </Button>
                  <Spacer />
                  <Button action={toggleEdit}>
                    <Image
                      systemName={editing ? "checkmark.circle.fill" : "pencil"}
                      font={19}
                      fontWeight="semibold"
                      foregroundStyle={editing ? C.selectedBorder : C.headerIcon}
                      frame={{ width: 36, height: 36 }}
                    />
                  </Button>
                </HStack>
              </ZStack>

              {/* 标题下细金线，与抽屉字标呼应 */}
              <VStack frame={{ width: 132, height: 1 }} background={{ style: C.goldLine, shape: { type: "rect", cornerRadius: 1 } }} />

              {/* 日历卡片（垂直居中，与参考图一致） */}
              <VStack
                padding={{ horizontal: 16, bottom: 14 }}
                frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
                onDragGesture={{
                  minDistance: 24,
                  onEnded: (d) => {
                    if (drawerOpen) return
                    const delta = swipeMonthDelta(d.translation.width, d.translation.height)
                    if (delta !== 0) shiftMonth(delta)
                  },
                }}
              >
                <Spacer minLength={0} />
                <VStack
                  spacing={0}
                  padding={{ horizontal: 8, top: 10, bottom: 12 }}
                  frame={{ maxWidth: "infinity" }}
                  background={{ style: C.card, shape: { type: "rect", cornerRadius: 18 } }}
                >
                  <MonthGrid cells={cells} metrics={metrics} onTap={editing ? onTapDay : undefined} />

                  {/* 本月统计条：四班天数 + 已排进度，填掉卡片下方的空白 */}
                  <HStack spacing={12} alignment="center" padding={{ horizontal: 6, top: 10 }} frame={{ maxWidth: "infinity" }}>
                    {SHIFTS.map((def) => (
                      <HStack key={def.id} spacing={4} alignment="center">
                        <VStack frame={{ width: 7, height: 7 }} background={{ style: def.color, shape: "circle" }} />
                        <Text font={12} foregroundStyle={C.textSub} lineLimit={1}>
                          {`${def.name} ${shiftCounts[def.id]}`}
                        </Text>
                      </HStack>
                    ))}
                    <Spacer minLength={4} />
                    <Text font={12} fontWeight="semibold" foregroundStyle={C.gold} lineLimit={1}>
                      {`已排 ${doneInMonth}/${monthDayCount}`}
                    </Text>
                  </HStack>
                </VStack>
                <Spacer minLength={0} />
              </VStack>

              {/* 底部：编辑面板 / 提示 */}
              {editing ? (
                <VStack padding={{ horizontal: 10, bottom: 6 }} frame={{ maxWidth: "infinity" }}>
                  {editPanel}
                </VStack>
              ) : (
                <VStack padding={{ horizontal: 16, bottom: 10 }} frame={{ maxWidth: "infinity" }}>
                  <Text font={12} foregroundStyle={C.headerSub} multilineTextAlignment="center" lineLimit={1}>
                    左右滑动切换月份 · 点右上角铅笔编辑排班
                  </Text>
                </VStack>
              )}
            </VStack>
          )
        }}
      </GeometryReader>

      {/* 回到今天：不在本月时浮现的鎏金胶囊 */}
      {viewYear !== now.getFullYear() || viewMonth !== now.getMonth() ? (
        <VStack frame={{ maxWidth: "infinity", maxHeight: "infinity" }} padding={{ bottom: editing ? 214 : 46 }}>
          <Spacer />
          <Button action={goToday}>
            <HStack
              spacing={6}
              alignment="center"
              padding={{ horizontal: 16, vertical: 9 }}
              background={{ style: C.gold, shape: { type: "rect", cornerRadius: 999 } }}
              shadow={{ color: "rgba(169,130,47,0.35)", radius: 10, x: 0, y: 4 }}
            >
              <Image systemName="calendar" font={13} fontWeight="semibold" foregroundStyle="#FFFFFF" />
              <Text font={13} fontWeight="semibold" foregroundStyle="#FFFFFF" lineLimit={1}>
                回到今天
              </Text>
            </HStack>
          </Button>
        </VStack>
      ) : null}

      {/* 左侧月份抽屉（1–12 月 + 健力宝字标 + 备份还原） */}
      {drawerOpen ? (
        <MonthDrawer
          year={viewYear}
          month={viewMonth}
          counts={drawerCounts}
          onPick={pickMonth}
          onClose={() => { setDrawerOpen(false); setConfirmRestore(false); pendingRestoreRef.current = null }}
          onBackup={() => { void backupToFile() }}
          onRestore={() => { void restoreFromFile() }}
          backupStatus={backupStatus}
          confirmRestore={confirmRestore}
        />
      ) : null}
    </ZStack>
  )
}
