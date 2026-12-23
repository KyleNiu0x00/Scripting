/**
 * shifts.ts — 班次定义与排班数据存取
 *
 * 排班数据按「YYYY-MM-DD → 班次 id」存在 Storage（本脚本私有域），
 * 页面与小组件读同一份数据。
 */

import type { Color } from "scripting"

export type ShiftId = "day" | "mid" | "night" | "rest"

export type ShiftDef = {
  id: ShiftId
  name: string
  color: Color
}

/** 班次定义（名称 + 颜色，与参考图一致） */
export const SHIFTS: ShiftDef[] = [
  { id: "day", name: "白班", color: "#38A8A2" },
  { id: "mid", name: "中班", color: "#C84FC4" },
  { id: "night", name: "夜班", color: "#5B6BF2" },
  { id: "rest", name: "休息", color: "#F0502B" },
]

export const SHIFT_MAP: Record<ShiftId, ShiftDef> = {
  day: SHIFTS[0],
  mid: SHIFTS[1],
  night: SHIFTS[2],
  rest: SHIFTS[3],
}

/**
 * v2：1.1.0 起启用。v1 里是测试排班，Kyle 要求全部清空，
 * 故换新键从空开始，旧测试数据不再读取（也不迁移）。
 */
const STORAGE_KEY = "shift-calendar.shifts.v2"

/** 结构化日志（只记动作与计数，不记整份排班数据） */
export function logShift(action: string, detail: string): void {
  console.log(`[shift-calendar] ${action} ${detail}`)
}

/** 日期 → "YYYY-MM-DD"（本地时区） */
export function dateKey(d: Date): string {
  const m = d.getMonth() + 1
  const day = d.getDate()
  return `${d.getFullYear()}-${m < 10 ? "0" + m : m}-${day < 10 ? "0" + day : day}`
}

/** "YYYY-MM-DD" → 本地 0 点的 Date */
export function fromKey(key: string): Date {
  const [y, m, d] = key.split("-").map((s) => parseInt(s, 10))
  return new Date(y, (m || 1) - 1, d || 1)
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days)
}

const KEY_RE = /^\d{4}-\d{2}-\d{2}$/

/** 键是否合法日期（防损坏/手改数据污染统计与网格） */
export function isValidKey(key: string): boolean {
  if (!KEY_RE.test(key)) return false
  const d = fromKey(key)
  return dateKey(d) === key
}

export function loadShifts(): Record<string, ShiftId> {
  const out: Record<string, ShiftId> = {}
  const raw = Storage.get<Record<string, string>>(STORAGE_KEY)
  if (raw && typeof raw === "object") {
    for (const k of Object.keys(raw)) {
      const v = raw[k]
      if (isValidKey(k) && (v === "day" || v === "mid" || v === "night" || v === "rest")) out[k] = v
    }
  }
  return out
}

/** 某月天数 */
export function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate()
}

/**
 * 选班后自动跳的下一天：同月内 +1，月底停在月底（不跨月）。
 * 返回 null 表示已在月底。
 */
export function nextSelectionKey(key: string): string | null {
  const d = fromKey(key)
  if (d.getDate() >= daysInMonth(d.getFullYear(), d.getMonth())) return null
  return dateKey(addDays(d, 1))
}

/**
 * 左右滑动切月判定：左→右（dx>0）上个月，右→左（dx<0）下个月。
 * 横向位移需 ≥56 且明显大于纵向，避免点按/竖划误触；不满足返回 0。
 */
export function swipeMonthDelta(dx: number, dy: number): number {
  if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.5) return 0
  return dx > 0 ? -1 : 1
}

export type MonthStats = {
  counts: Record<ShiftId, number>
  done: number
  days: number
}

/** 某月各班天数（页面统计条与小组件底部小字共用，唯一实现） */
export function monthStats(shifts: Record<string, ShiftId>, year: number, month: number): MonthStats {
  const prefix = `${year}-${String(month + 1).padStart(2, "0")}-`
  const counts: Record<ShiftId, number> = { day: 0, mid: 0, night: 0, rest: 0 }
  let done = 0
  for (const k of Object.keys(shifts)) {
    if (k.startsWith(prefix) && shifts[k] in counts) {
      counts[shifts[k]]++
      done++
    }
  }
  return { counts, done, days: daysInMonth(year, month) }
}

/** 某年 12 个月各自已排天数（抽屉标注） */
export function countsByMonth(shifts: Record<string, ShiftId>, year: number): number[] {
  const out: number[] = new Array(12).fill(0)
  for (const k of Object.keys(shifts)) {
    const parts = k.split("-")
    if (parseInt(parts[0], 10) === year) {
      const m = parseInt(parts[1], 10) - 1
      if (m >= 0 && m < 12) out[m]++
    }
  }
  return out
}

/** 周期轮班：从 start 起按 pattern 循环铺 days 天，返回新表（不改原表） */
export function applyPattern(
  shifts: Record<string, ShiftId>,
  start: Date,
  pattern: ShiftId[],
  days: number,
): Record<string, ShiftId> {
  const next = { ...shifts }
  if (pattern.length === 0 || days <= 0) return next
  for (let i = 0; i < days; i++) {
    next[dateKey(addDays(start, i))] = pattern[i % pattern.length]
  }
  return next
}

export function saveShifts(shifts: Record<string, ShiftId>): void {
  Storage.set(STORAGE_KEY, shifts)
}

export function shiftOf(shifts: Record<string, ShiftId>, date: Date): ShiftDef | undefined {
  const id = shifts[dateKey(date)]
  return id ? SHIFT_MAP[id] : undefined
}

/** 备份文件格式标识，还原时校验，防止选错文件覆盖排班 */
export const BACKUP_APP = "shift-calendar"
export const BACKUP_VERSION = 1

/** 排班 → 备份 JSON 文本（键排序，同一份数据导出一致） */
export function serializeBackup(shifts: Record<string, ShiftId>, exportedAt: string): string {
  const sorted: Record<string, ShiftId> = {}
  for (const k of Object.keys(shifts).sort()) {
    if (isValidKey(k)) sorted[k] = shifts[k]
  }
  return JSON.stringify({ app: BACKUP_APP, version: BACKUP_VERSION, exportedAt, shifts: sorted }, null, 2)
}

/** 备份文件名：排班备份-2026-12-23.json */
export function backupFileName(date: string): string {
  return `排班备份-${date}.json`
}

export type BackupParse =
  | { ok: true; shifts: Record<string, ShiftId>; count: number }
  | { ok: false; error: string }

/** 解析备份文件：格式/版本不对或无有效排班一律拒绝，坏数据绝不覆盖现有排班 */
export function parseBackup(text: string | null | undefined): BackupParse {
  if (!text || !text.trim()) return { ok: false, error: "文件是空的" }
  let data: any
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: "这个文件不是排班备份" }
  }
  if (!data || data.app !== BACKUP_APP || typeof data.shifts !== "object" || data.shifts === null) {
    return { ok: false, error: "这个文件不是排班备份" }
  }
  if (data.version !== BACKUP_VERSION) return { ok: false, error: `备份版本不支持（v${data.version}）` }
  const out: Record<string, ShiftId> = {}
  for (const k of Object.keys(data.shifts)) {
    const v = data.shifts[k]
    if (isValidKey(k) && (v === "day" || v === "mid" || v === "night" || v === "rest")) out[k] = v
  }
  const count = Object.keys(out).length
  if (count === 0) return { ok: false, error: "备份里没有有效排班" }
  return { ok: true, shifts: out, count }
}
