/**
 * games_g.tsx — 小游戏玩法组 G
 * 挖宝藏（Kyle 2026-12-26 委托，先做独立 Demo 0.1.x 真机看过后整合进来）：
 * 小人开钻头车在地下截面（全可见）向下挖宝，100 关种子固定生成、越往后越深越难；
 * 每关挖够目标金币后钻到最底层开宝藏门通关。金币/钻石/宝箱/燃料/爱心，
 * 大便炸弹、带裂纹假金币陷阱、硬岩石。图形全部 Canvas 原创绘制，无素材无网络。
 * 全部文案三语；可点元素一律死宽高 + HitLayer 整面点击；定时器卸载清理。
 */

import { Canvas, HStack, Spacer, Text, VStack, ZStack, useEffect, useRef, useState } from "scripting"
import { makeL, ToolProps, useSavedState } from "./theme"
import { Chip, GlassCard, Hint, HitLayer, PrimaryButton, ResultBanner, Screen } from "./ui"

type Props = ToolProps & { onBack: () => void }
type Ctx = any

// === DIG LOGIC START ===
export const DIG_COLS = 9
export const DIG_MAX_LEVEL = 100
export const COIN_VALUES: Record<string, number> = { gold: 10, diamond: 30, chest: 80 }

export type CellKind =
  | "dirt" | "rock" | "gold" | "diamond" | "chest"
  | "poop" | "trap" | "fuel" | "heart" | "gate"
export type DigCell = { kind: CellKind; dug: boolean; hp: number }
export type LevelCfg = { level: number; rows: number; target: number; fuel: number; hearts: number }
export type DigPhase = "playing" | "clear" | "over"
export type DigState = {
  cfg: LevelCfg
  cells: DigCell[][]
  px: number
  py: number // -1 = 地面
  face: number
  dirX: number
  dirY: number
  coins: number
  fuel: number
  hearts: number
  phase: DigPhase
  dugCount: number
}

export function levelConfig(level: number): LevelCfg {
  const lv = Math.max(1, Math.min(DIG_MAX_LEVEL, Math.floor(level)))
  const t = (lv - 1) / (DIG_MAX_LEVEL - 1)
  const rows = Math.round(12 + t * 18) // 12 → 30 层深
  const target = Math.round((40 + (lv - 1) * 3.94) / 10) * 10 // 40 → 430 金币
  const fuel = Math.round(80 + rows * 5 - t * 15)
  return { level: lv, rows, target, fuel, hearts: 3 }
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let x = Math.imul(a ^ (a >>> 15), 1 | a)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

export function makeDigState(level: number): DigState {
  const cfg = levelConfig(level)
  const t = (cfg.level - 1) / (DIG_MAX_LEVEL - 1)
  const rnd = mulberry32(cfg.level * 7919 + 13)
  const pRock = 0.05 + t * 0.1
  const pPoop = 0.018 + t * 0.055
  const pTrap = 0.012 + t * 0.045
  const pGold = 0.105
  const pDiamond = 0.016 + t * 0.02

  const cells: DigCell[][] = []
  for (let y = 0; y < cfg.rows; y++) {
    const row: DigCell[] = []
    for (let x = 0; x < DIG_COLS; x++) {
      const r = rnd()
      let kind: CellKind = "dirt"
      if (r < pRock) kind = "rock"
      else if (r < pRock + pPoop) kind = "poop"
      else if (r < pRock + pPoop + pTrap) kind = "trap"
      else if (r < pRock + pPoop + pTrap + pGold) kind = "gold"
      else if (r < pRock + pPoop + pTrap + pGold + pDiamond) kind = "diamond"
      // 出生点下方两层不放机关，第一步不踩雷
      if (y < 2 && Math.abs(x - 4) <= 1 && (kind === "poop" || kind === "trap")) kind = "dirt"
      row.push({ kind, dug: false, hp: kind === "rock" ? 2 : 1 })
    }
    cells.push(row)
  }

  const place = (kind: CellKind, count: number, minY: number) => {
    let placed = 0
    let guard = 0
    while (placed < count && guard++ < 400) {
      const x = Math.floor(rnd() * DIG_COLS)
      const y = minY + Math.floor(rnd() * (cfg.rows - 1 - minY))
      if (cells[y][x].kind === "dirt") {
        cells[y][x] = { kind, dug: false, hp: 1 }
        placed++
      }
    }
  }
  place("chest", cfg.level >= 60 ? 2 : 1, Math.floor(cfg.rows * 0.55))
  place("fuel", 2 + Math.floor(t * 2), 3)
  place("heart", 1, Math.floor(cfg.rows * 0.4))

  // 宝藏门：最底层正中，周围一圈清掉机关，免得开门瞬间被炸
  const gateX = Math.floor(DIG_COLS / 2)
  const gateY = cfg.rows - 1
  for (let dy = -1; dy <= 0; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const c = cells[gateY + dy]?.[gateX + dx]
      if (c && (c.kind === "poop" || c.kind === "trap")) c.kind = "dirt"
    }
  }
  cells[gateY][gateX] = { kind: "gate", dug: false, hp: 1 }

  // 保证可收集金币总量 ≥ 目标的 1.5 倍，关卡一定能过
  const totalValue = () =>
    cells.flat().reduce((sum, c) => sum + (COIN_VALUES[c.kind] || 0), 0)
  let guard = 0
  while (totalValue() < cfg.target * 1.5 && guard++ < 600) {
    const x = Math.floor(rnd() * DIG_COLS)
    const y = Math.floor(rnd() * (cfg.rows - 1))
    if (cells[y][x].kind === "dirt") {
      cells[y][x] = { kind: rnd() < 0.25 ? "diamond" : "gold", dug: false, hp: 1 }
    }
  }

  return {
    cfg,
    cells,
    px: gateX,
    py: -1,
    face: 1,
    dirX: 0,
    dirY: 1,
    coins: 0,
    fuel: cfg.fuel,
    hearts: cfg.hearts,
    phase: "playing",
    dugCount: 0,
  }
}

/** 一步移动/挖掘。返回事件列表供界面播音效与提示。 */
export function stepDig(s: DigState, dx: number, dy: number): string[] {
  if (s.phase !== "playing") return []
  const nx = s.px + dx
  const ny = s.py + dy
  if (dx !== 0) s.face = dx
  s.dirX = dx
  s.dirY = dy
  if (nx < 0 || nx >= DIG_COLS || ny < -1 || ny >= s.cfg.rows) return ["bump"]

  // 地面横移不耗燃料
  if (ny === -1) {
    s.px = nx
    s.py = ny
    return ["move"]
  }

  const cell = s.cells[ny][nx]

  if (cell.kind === "gate") {
    if (s.coins >= s.cfg.target) {
      s.px = nx
      s.py = ny
      s.phase = "clear"
      return ["clear"]
    }
    return ["need"]
  }

  if (cell.dug) {
    s.fuel -= 1
    s.px = nx
    s.py = ny
    if (s.fuel <= 0) {
      s.fuel = 0
      s.phase = "over"
      return ["move", "over"]
    }
    return ["move"]
  }

  // 硬岩石要挖两下，第一下只裂开
  if (cell.kind === "rock" && cell.hp > 1) {
    cell.hp -= 1
    s.fuel -= 3
    if (s.fuel <= 0) {
      s.fuel = 0
      s.phase = "over"
      return ["rock", "over"]
    }
    return ["rock"]
  }

  cell.dug = true
  s.dugCount++
  s.fuel -= cell.kind === "rock" ? 3 : 2
  s.px = nx
  s.py = ny
  const events: string[] = ["dig"]
  switch (cell.kind) {
    case "gold":
    case "diamond":
    case "chest":
      s.coins += COIN_VALUES[cell.kind]
      events.push(cell.kind)
      break
    case "fuel":
      s.fuel += 30
      events.push("fuel")
      break
    case "heart":
      s.hearts = Math.min(5, s.hearts + 1)
      events.push("heart")
      break
    case "poop":
      s.hearts -= 1
      s.coins = Math.max(0, s.coins - 15)
      events.push("poop")
      break
    case "trap":
      s.coins = Math.max(0, s.coins - 20)
      s.fuel -= 10
      events.push("trap")
      break
  }
  if (s.hearts <= 0) {
    s.hearts = 0
    s.phase = "over"
    events.push("over")
  } else if (s.fuel <= 0) {
    s.fuel = 0
    s.phase = "over"
    events.push("over")
  }
  return events
}

/** 舞台滑动方向：位移太小返回 null，纵横取占主导的一轴 */
export function digSwipeDir(dx: number, dy: number): [number, number] | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return null
  if (Math.abs(dx) >= Math.abs(dy)) return [dx > 0 ? 1 : -1, 0]
  return [0, dy > 0 ? 1 : -1]
}
// === DIG LOGIC END ===

// ============================================================
// Canvas 绘制：地下截面 / 钻头车小人 / 机关宝物
// ============================================================

const CELL = 40
const STAGE_W = DIG_COLS * CELL // 360
const VIEW_ROWS = 10
const STAGE_H = VIEW_ROWS * CELL // 400

function circle(ctx: Ctx, x: number, y: number, r: number, fill?: string, stroke?: string, lw = 2) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = lw
    ctx.stroke()
  }
}

function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: any) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}

function hash2(x: number, y: number) {
  let h = (x * 374761393 + y * 668265263) | 0
  h = Math.imul(h ^ (h >> 13), 1274126177)
  return ((h ^ (h >> 16)) >>> 0) / 4294967296
}

function dirtColor(depth: number, rows: number): string {
  const t = Math.min(1, depth / Math.max(1, rows))
  const top = [146, 96, 58]
  const mid = [110, 66, 44]
  const deep = [58, 40, 58]
  const a = t < 0.5 ? top : mid
  const b = t < 0.5 ? mid : deep
  const k = t < 0.5 ? t * 2 : (t - 0.5) * 2
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * k))
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

function drawCoin(ctx: Ctx, cx: number, cy: number, r: number, fake: boolean, frame: number) {
  const squash = 0.82 + 0.18 * Math.abs(Math.sin(frame / 9 + cx))
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(squash, 1)
  circle(ctx, 0, 0, r, fake ? "#C9A44C" : "#FFC93D", fake ? "#8A6D2F" : "#D9930D", 2)
  circle(ctx, 0, 0, r * 0.68, undefined, fake ? "rgba(90,64,20,0.55)" : "rgba(160,100,0,0.5)", 1.6)
  ctx.fillStyle = fake ? "#7A5C1E" : "#9A6200"
  ctx.font = Math.round(r * 1.05)
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillText("¥", 0, 0.5)
  if (fake) {
    // 假金币的破绽：一条裂纹（仔细看能分辨）
    ctx.beginPath()
    ctx.moveTo(-r * 0.5, -r * 0.8)
    ctx.lineTo(-r * 0.1, -r * 0.2)
    ctx.lineTo(-r * 0.45, r * 0.35)
    ctx.lineTo(0, r * 0.85)
    ctx.strokeStyle = "rgba(60,40,10,0.8)"
    ctx.lineWidth = 1.6
    ctx.stroke()
  }
  ctx.restore()
}

function drawItem(ctx: Ctx, kind: CellKind, cx: number, cy: number, frame: number, hp: number) {
  switch (kind) {
    case "gold":
      drawCoin(ctx, cx, cy, 11, false, frame)
      break
    case "trap":
      drawCoin(ctx, cx, cy - 2, 11, true, frame)
      // 底下藏着小尖刺
      ctx.beginPath()
      for (let i = -1; i <= 1; i++) {
        ctx.moveTo(cx + i * 10 - 4, cy + 15)
        ctx.lineTo(cx + i * 10, cy + 6)
        ctx.lineTo(cx + i * 10 + 4, cy + 15)
      }
      ctx.fillStyle = "#B8BDC9"
      ctx.fill()
      break
    case "diamond": {
      ctx.beginPath()
      ctx.moveTo(cx - 12, cy - 5)
      ctx.lineTo(cx - 5, cy - 13)
      ctx.lineTo(cx + 5, cy - 13)
      ctx.lineTo(cx + 12, cy - 5)
      ctx.lineTo(cx, cy + 14)
      ctx.closePath()
      ctx.fillStyle = "#5AD6F2"
      ctx.fill()
      ctx.strokeStyle = "#1B8FB8"
      ctx.lineWidth = 1.8
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(cx - 12, cy - 5)
      ctx.lineTo(cx + 12, cy - 5)
      ctx.moveTo(cx - 5, cy - 13)
      ctx.lineTo(cx, cy + 14)
      ctx.moveTo(cx + 5, cy - 13)
      ctx.lineTo(cx, cy + 14)
      ctx.strokeStyle = "rgba(255,255,255,0.75)"
      ctx.lineWidth = 1.2
      ctx.stroke()
      if (frame % 40 < 6) {
        ctx.fillStyle = "rgba(255,255,255,0.95)"
        ctx.font = 12
        ctx.textAlign = "center"
        ctx.fillText("✦", cx + 11, cy - 10)
      }
      break
    }
    case "chest": {
      rrect(ctx, cx - 15, cy - 4, 30, 17, 3, "#8A5A2B")
      rrect(ctx, cx - 15, cy - 13, 30, 11, 5, "#A66E35")
      rrect(ctx, cx - 2.5, cy - 13, 5, 26, 2, "#FFC93D")
      circle(ctx, cx, cy - 1, 4.5, "#FFD95E", "#B57E00", 1.4)
      break
    }
    case "poop": {
      // 大便炸弹：棕色便便 + 黑色炸弹引线火花
      ctx.beginPath()
      ctx.ellipse(cx, cy + 9, 13, 7, 0, 0, Math.PI * 2)
      ctx.fillStyle = "#7A4A21"
      ctx.fill()
      ctx.beginPath()
      ctx.ellipse(cx, cy + 2, 10, 6.5, 0, 0, Math.PI * 2)
      ctx.fillStyle = "#8F5A2B"
      ctx.fill()
      ctx.beginPath()
      ctx.ellipse(cx + 1, cy - 5, 6.5, 5.5, 0, 0, Math.PI * 2)
      ctx.fillStyle = "#A66E35"
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(cx + 2, cy - 10)
      ctx.quadraticCurveTo(cx + 7, cy - 16, cx + 11, cy - 14)
      ctx.strokeStyle = "#3A3A44"
      ctx.lineWidth = 2
      ctx.stroke()
      const spark = frame % 12 < 6
      ctx.fillStyle = spark ? "#FFD93D" : "#FF8A3D"
      ctx.font = 13
      ctx.textAlign = "center"
      ctx.fillText("✦", cx + 13, cy - 12)
      // 两只小眼睛，一脸坏笑
      circle(ctx, cx - 4, cy + 3, 1.8, "#2B1A0A")
      circle(ctx, cx + 4, cy + 3, 1.8, "#2B1A0A")
      break
    }
    case "rock": {
      ctx.beginPath()
      ctx.moveTo(cx - 16, cy + 12)
      ctx.lineTo(cx - 13, cy - 6)
      ctx.lineTo(cx - 4, cy - 14)
      ctx.lineTo(cx + 8, cy - 12)
      ctx.lineTo(cx + 16, cy - 2)
      ctx.lineTo(cx + 14, cy + 12)
      ctx.closePath()
      ctx.fillStyle = "#7C828E"
      ctx.fill()
      ctx.strokeStyle = "#565C66"
      ctx.lineWidth = 1.8
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(cx - 4, cy - 14)
      ctx.lineTo(cx, cy)
      ctx.lineTo(cx + 14, cy + 12)
      ctx.strokeStyle = "rgba(255,255,255,0.35)"
      ctx.lineWidth = 1.4
      ctx.stroke()
      if (hp < 2) {
        ctx.beginPath()
        ctx.moveTo(cx - 10, cy - 10)
        ctx.lineTo(cx - 2, cy - 1)
        ctx.lineTo(cx - 8, cy + 8)
        ctx.moveTo(cx - 2, cy - 1)
        ctx.lineTo(cx + 8, cy + 4)
        ctx.strokeStyle = "#2E3238"
        ctx.lineWidth = 2
        ctx.stroke()
      }
      break
    }
    case "fuel": {
      rrect(ctx, cx - 9, cy - 12, 18, 25, 3, "#E84C3D")
      rrect(ctx, cx - 9, cy - 12, 18, 6, 3, "#B93224")
      ctx.beginPath()
      ctx.moveTo(cx - 6, cy - 2)
      ctx.lineTo(cx + 6, cy + 8)
      ctx.moveTo(cx + 6, cy - 2)
      ctx.lineTo(cx - 6, cy + 8)
      ctx.strokeStyle = "#FFD9D2"
      ctx.lineWidth = 2.4
      ctx.stroke()
      break
    }
    case "heart": {
      ctx.beginPath()
      ctx.moveTo(cx, cy + 12)
      ctx.bezierCurveTo(cx - 16, cy + 1, cx - 11, cy - 13, cx, cy - 5)
      ctx.bezierCurveTo(cx + 11, cy - 13, cx + 16, cy + 1, cx, cy + 12)
      ctx.fillStyle = "#FF5C7A"
      ctx.fill()
      ctx.strokeStyle = "#D63A5C"
      ctx.lineWidth = 1.6
      ctx.stroke()
      circle(ctx, cx - 5, cy - 5, 2.6, "rgba(255,255,255,0.75)")
      break
    }
    default:
      break
  }
}

function drawGate(ctx: Ctx, cx: number, cy: number, s: DigState, frame: number) {
  const open = s.coins >= s.cfg.target
  // 石拱门
  rrect(ctx, cx - 19, cy - 19, 38, 38, 8, "#5A4A6E")
  rrect(ctx, cx - 14, cy - 14, 28, 33, 12, open ? "#FFD95E" : "#8A6D2F")
  if (open) {
    const g = ctx.createLinearGradient(cx, cy - 14, cx, cy + 19)
    g.addColorStop(0, "#FFF3B0")
    g.addColorStop(1, "#FFB703")
    rrect(ctx, cx - 14, cy - 14, 28, 33, 12, g)
  }
  ctx.beginPath()
  ctx.moveTo(cx, cy - 14)
  ctx.lineTo(cx, cy + 19)
  ctx.strokeStyle = "rgba(90,60,0,0.55)"
  ctx.lineWidth = 2
  ctx.stroke()
  circle(ctx, cx - 4, cy + 3, 2.6, "#7A5200")
  circle(ctx, cx + 4, cy + 3, 2.6, "#7A5200")
  ctx.fillStyle = open ? "#7A5200" : "#FFE9A8"
  ctx.font = 11
  ctx.textAlign = "center"
  ctx.fillText(open ? "OPEN" : `¥${s.cfg.target}`, cx, cy - 6)
  if (open && frame % 30 < 15) {
    ctx.fillStyle = "rgba(255,255,255,0.95)"
    ctx.font = 13
    ctx.fillText("✦", cx + 15, cy - 13)
    ctx.fillText("✦", cx - 15, cy - 4)
  }
}

/** 钻头车 + 小人。cx/cy 为格子中心，dir 为钻头方向 */
function drawDrillCar(ctx: Ctx, cx: number, cy: number, s: DigState, frame: number, digging: boolean) {
  const bob = digging ? Math.sin(frame * 1.4) * 1.2 : Math.sin(frame / 7) * 0.7
  ctx.save()
  ctx.translate(cx, cy + bob)

  // 钻头（朝挖掘方向，旋转条纹）
  const ang = Math.atan2(s.dirY, s.dirX)
  ctx.save()
  ctx.rotate(ang)
  ctx.translate(15, 0)
  ctx.beginPath()
  ctx.moveTo(0, -10)
  ctx.lineTo(19, 0)
  ctx.lineTo(0, 10)
  ctx.closePath()
  ctx.fillStyle = "#C7CEDA"
  ctx.fill()
  ctx.strokeStyle = "#7C8798"
  ctx.lineWidth = 1.6
  ctx.stroke()
  for (let i = 0; i < 3; i++) {
    const off = ((frame * (digging ? 2.2 : 0.5) + i * 6) % 18) - 2
    if (off < 0 || off > 16) continue
    const half = 10 * (1 - off / 19)
    ctx.beginPath()
    ctx.moveTo(off, -half)
    ctx.lineTo(off + 4, half)
    ctx.strokeStyle = "#7C8798"
    ctx.lineWidth = 2
    ctx.stroke()
  }
  ctx.restore()

  // 履带
  rrect(ctx, -16, 8, 32, 10, 5, "#33363F")
  for (const wx of [-10, 0, 10]) circle(ctx, wx, 13, 3.4, "#8A93A3", "#22242B", 1.2)
  // 车身
  const bodyG = ctx.createLinearGradient(0, -12, 0, 10)
  bodyG.addColorStop(0, "#FFB703")
  bodyG.addColorStop(1, "#F07B3F")
  rrect(ctx, -16, -6, 31, 16, 6, bodyG)
  rrect(ctx, -16, 4, 31, 3, 1.5, "#D95D27")
  // 驾驶舱玻璃
  rrect(ctx, -11, -17, 20, 13, 6, "rgba(168,226,255,0.88)")
  ctx.beginPath()
  ctx.moveTo(-8, -15)
  ctx.lineTo(-2, -15)
  ctx.lineTo(-7, -6)
  ctx.lineTo(-11, -6)
  ctx.closePath()
  ctx.fillStyle = "rgba(255,255,255,0.55)"
  ctx.fill()
  // 小人：头 + 安全帽 + 眼睛朝向
  circle(ctx, -1, -10, 5.6, "#FFCF9E")
  ctx.beginPath()
  ctx.arc(-1, -11.5, 6.2, Math.PI, 0)
  ctx.closePath()
  ctx.fillStyle = "#FFD93D"
  ctx.fill()
  rrect(ctx, -8, -12.5, 14, 2.6, 1.3, "#F2B705")
  circle(ctx, -1 + s.face * 2.6, -9.5, 1.15, "#2B2B33")
  ctx.beginPath()
  ctx.arc(-1 + s.face * 1.6, -6.8, 2, 0.15 * Math.PI, 0.85 * Math.PI)
  ctx.strokeStyle = "#8A5A33"
  ctx.lineWidth = 1.3
  ctx.stroke()
  // 车灯
  circle(ctx, 13, 1, 2.6, "#FFF3B0", "#D9930D", 1)
  ctx.restore()
}

type Particle = { x: number; y: number; vx: number; vy: number; life: number; color: string; r: number }

function drawStage(
  ctx: Ctx,
  s: DigState,
  cam: number,
  animX: number,
  animY: number,
  frame: number,
  particles: Particle[],
  shake: number,
  dark: boolean,
) {
  const shakeX = shake > 0 ? Math.sin(frame * 2.4) * 3 : 0
  const shakeY = shake > 0 ? Math.cos(frame * 2.9) * 2 : 0
  ctx.save()
  ctx.translate(shakeX, shakeY)
  // 地下底色
  ctx.fillStyle = "#241722"
  ctx.fillRect(-6, -6, STAGE_W + 12, STAGE_H + 12)

  const firstRow = Math.floor(cam) - 1
  for (let r = firstRow; r < firstRow + VIEW_ROWS + 2; r++) {
    const sy = (r - cam) * CELL
    if (sy > STAGE_H || sy + CELL < 0) continue
    if (r === -1) {
      // 地面：天空 + 草地
      const g = ctx.createLinearGradient(0, sy, 0, sy + CELL)
      g.addColorStop(0, dark ? "#1B2A52" : "#8ED4FF")
      g.addColorStop(1, dark ? "#2E4470" : "#D8F3FF")
      ctx.fillStyle = g
      ctx.fillRect(0, sy, STAGE_W, CELL)
      circle(ctx, STAGE_W - 42, sy + 13, 10, dark ? "#F5EFD0" : "#FFD93D")
      for (let i = 0; i < 3; i++) {
        const cloudX = ((i * 137 + frame * 0.25) % (STAGE_W + 70)) - 35
        ctx.beginPath()
        ctx.ellipse(cloudX, sy + 11 + i * 3, 22, 7, 0, 0, Math.PI * 2)
        ctx.fillStyle = dark ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.9)"
        ctx.fill()
      }
      ctx.fillStyle = dark ? "#2E7D4F" : "#4CAF50"
      ctx.fillRect(0, sy + CELL - 9, STAGE_W, 9)
      ctx.fillStyle = dark ? "#3FA065" : "#66BB6A"
      for (let x = 0; x < STAGE_W; x += 9) {
        const h = 4 + hash2(x, 7) * 5
        ctx.fillRect(x, sy + CELL - 9 - h, 2.4, h)
      }
      // 关卡牌子
      rrect(ctx, 8, sy + 12, 52, 19, 5, "#8A5A2B")
      ctx.fillStyle = "#FFE9A8"
      ctx.font = 12
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"
      ctx.fillText(`Lv.${s.cfg.level}`, 34, sy + 22)
      continue
    }
    if (r < 0 || r >= s.cfg.rows) continue
    for (let x = 0; x < DIG_COLS; x++) {
      const cell = s.cells[r][x]
      const sx = x * CELL
      if (cell.dug) {
        ctx.fillStyle = "#2B1D26"
        ctx.fillRect(sx, sy, CELL, CELL)
        ctx.fillStyle = "rgba(0,0,0,0.35)"
        ctx.fillRect(sx, sy, CELL, 5)
        ctx.fillRect(sx, sy, 4, CELL)
        ctx.fillStyle = "rgba(255,220,170,0.10)"
        ctx.fillRect(sx, sy + CELL - 4, CELL, 4)
      } else {
        ctx.fillStyle = dirtColor(r, s.cfg.rows)
        ctx.fillRect(sx, sy, CELL, CELL)
        // 土层纹理：确定性小石子
        for (let i = 0; i < 3; i++) {
          const hx = hash2(x * 3 + i, r * 5 + i)
          const hy = hash2(x * 7 + i, r * 3 + i)
          circle(ctx, sx + 6 + hx * 28, sy + 6 + hy * 28, 1.6 + hx * 1.8, "rgba(0,0,0,0.16)")
        }
        ctx.fillStyle = "rgba(255,235,200,0.07)"
        ctx.fillRect(sx, sy, CELL, 3)
        const cx = sx + CELL / 2
        const cy = sy + CELL / 2
        if (cell.kind === "gate") drawGate(ctx, cx, cy, s, frame)
        else if (cell.kind !== "dirt") drawItem(ctx, cell.kind, cx, cy, frame, cell.hp)
      }
      ctx.strokeStyle = "rgba(0,0,0,0.14)"
      ctx.lineWidth = 1
      ctx.strokeRect(sx + 0.5, sy + 0.5, CELL - 1, CELL - 1)
    }
    // 深度标尺
    if (r % 5 === 4) {
      ctx.fillStyle = "rgba(255,255,255,0.4)"
      ctx.font = 10
      ctx.textAlign = "right"
      ctx.textBaseline = "middle"
      ctx.fillText(`${(r + 1) * 2}m`, STAGE_W - 4, sy + 10)
    }
  }

  // 粒子（世界坐标 → 屏幕）
  for (const p of particles) {
    const py = p.y - cam * CELL
    if (py < -10 || py > STAGE_H + 10) continue
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 14))
    circle(ctx, p.x, py, p.r, p.color)
  }
  ctx.globalAlpha = 1

  const carX = animX * CELL + CELL / 2
  const carY = (animY - cam) * CELL + CELL / 2
  drawDrillCar(ctx, carX, carY, s, frame, shake > 0)
  ctx.restore()

  // 舞台圆角描边
  ctx.beginPath()
  ctx.moveTo(20, 0.5)
  ctx.lineTo(STAGE_W - 20, 0.5)
  ctx.quadraticCurveTo(STAGE_W - 0.5, 0.5, STAGE_W - 0.5, 20)
  ctx.lineTo(STAGE_W - 0.5, STAGE_H - 20)
  ctx.quadraticCurveTo(STAGE_W - 0.5, STAGE_H - 0.5, STAGE_W - 20, STAGE_H - 0.5)
  ctx.lineTo(20, STAGE_H - 0.5)
  ctx.quadraticCurveTo(0.5, STAGE_H - 0.5, 0.5, STAGE_H - 20)
  ctx.lineTo(0.5, 20)
  ctx.quadraticCurveTo(0.5, 0.5, 20, 0.5)
  ctx.closePath()
  ctx.strokeStyle = dark ? "rgba(255,255,255,0.22)" : "rgba(90,50,20,0.28)"
  ctx.lineWidth = 1.6
  ctx.stroke()
}

// ============================================================
// 游戏界面
// ============================================================

export function DigGame({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [cleared, setCleared] = useSavedState("progress.dig", 0)
  const [view, setView] = useState<"game" | "levels">("game")
  const clearedMaxRef = useRef(cleared)
  const stateRef = useRef<DigState>(makeDigState(Math.min(DIG_MAX_LEVEL, cleared + 1)))
  const feedbackRef = useRef(feedback)
  feedbackRef.current = feedback
  const heldRef = useRef<[number, number] | null>(null)
  const swipeAnchorRef = useRef<{ x: number; y: number } | null>(null)
  const particlesRef = useRef<Particle[]>([])
  const shakeRef = useRef(0)
  const animRef = useRef({ x: stateRef.current.px, y: stateRef.current.py, cam: -1 })
  const clearedRef = useRef(false)
  const [paused, setPaused] = useState(false)
  const pausedRef = useRef(false)
  const [msg, setMsg] = useState("")
  const frameRef = useRef(0)
  const [, setTick] = useState(0)

  const s = stateRef.current

  function spawnParticles(gx: number, gy: number, colors: string[], n: number, power = 2.4) {
    const cx = gx * CELL + CELL / 2
    const cy = gy * CELL + CELL / 2
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const v = (0.5 + Math.random()) * power
      particlesRef.current.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 1.2,
        life: 16 + Math.random() * 14,
        color: colors[i % colors.length],
        r: 1.8 + Math.random() * 2.6,
      })
    }
    if (particlesRef.current.length > 140) particlesRef.current.splice(0, particlesRef.current.length - 140)
  }

  function doStep(dx: number, dy: number) {
    const st = stateRef.current
    if (pausedRef.current || st.phase !== "playing") return
    const events = stepDig(st, dx, dy)
    const top = ["clear", "over", "poop", "trap", "chest", "diamond", "gold", "fuel", "heart", "need", "rock", "dig"].find((e) =>
      events.includes(e),
    )
    switch (top) {
      case "clear":
        feedbackRef.current("win")
        spawnParticles(st.px, st.py, ["#FFD93D", "#FF8A3D", "#5AD6F2", "#FF5C7A"], 42, 3.4)
        setMsg(L("宝藏门打开啦！", "寶藏門打開啦！", "The treasure gate opens!"))
        if (!clearedRef.current) {
          clearedRef.current = true
          if (st.cfg.level > clearedMaxRef.current) {
            clearedMaxRef.current = st.cfg.level
            setCleared(st.cfg.level)
          }
        }
        break
      case "over":
        feedbackRef.current("error")
        setMsg(
          st.hearts <= 0
            ? L("钻头车被炸坏了…", "鑽頭車被炸壞了…", "The drill car is wrecked…")
            : L("燃料用完了…", "燃料用完了…", "Out of fuel…"),
        )
        break
      case "poop":
        feedbackRef.current("boom")
        shakeRef.current = 9
        spawnParticles(st.px, st.py, ["#7A4A21", "#A66E35", "#FF8A3D", "#3A3A44"], 30, 3.2)
        setMsg(L("💩 大便炸弹！-1 爱心，-15 金币", "💩 大便炸彈！-1 愛心，-15 金幣", "💩 Poop bomb! -1 heart, -15 coins"))
        break
      case "trap":
        feedbackRef.current("error")
        shakeRef.current = 5
        spawnParticles(st.px, st.py, ["#C9A44C", "#B8BDC9"], 16)
        setMsg(L("假金币陷阱！-20 金币，-10 燃料", "假金幣陷阱！-20 金幣，-10 燃料", "Fake coin trap! -20 coins, -10 fuel"))
        break
      case "chest":
        feedbackRef.current("win")
        spawnParticles(st.px, st.py, ["#FFD93D", "#FFB703"], 30, 3)
        setMsg(L("宝箱！+80 金币", "寶箱！+80 金幣", "Treasure chest! +80 coins"))
        break
      case "diamond":
        feedbackRef.current("pop")
        spawnParticles(st.px, st.py, ["#5AD6F2", "#FFFFFF"], 16)
        setMsg(L("钻石！+30 金币", "鑽石！+30 金幣", "Diamond! +30 coins"))
        break
      case "gold":
        feedbackRef.current("pop")
        spawnParticles(st.px, st.py, ["#FFC93D", "#FFD95E"], 10)
        setMsg("")
        break
      case "fuel":
        feedbackRef.current("flip")
        setMsg(L("燃料桶！+30 燃料", "燃料桶！+30 燃料", "Fuel can! +30 fuel"))
        break
      case "heart":
        feedbackRef.current("flip")
        setMsg(L("爱心！+1 生命", "愛心！+1 生命", "Heart! +1 life"))
        break
      case "need":
        feedbackRef.current("error")
        setMsg(
          L(
            `金币不够，还差 ${st.cfg.target - st.coins} 才能开门`,
            `金幣不夠，還差 ${st.cfg.target - st.coins} 才能開門`,
            `Need ${st.cfg.target - st.coins} more coins to open the gate`,
          ),
        )
        break
      case "rock":
        feedbackRef.current("tap")
        shakeRef.current = 3
        spawnParticles(st.px + dx, st.py + dy, ["#9AA3B2", "#6E7684"], 8)
        break
      case "dig":
        feedbackRef.current("tap")
        spawnParticles(st.px, st.py, ["#A66E35", "#7A4A21", "#C98B4B"], 9)
        break
    }
    if (st.phase !== "playing") heldRef.current = null
    setTick((t) => t + 1)
  }

  useEffect(() => {
    let frame = 0
    const timer = setInterval(() => {
      frame++
      const st = stateRef.current
      // 按住连续挖：每 4 帧（200ms）一步
      if (heldRef.current && frame % 4 === 0) doStep(heldRef.current[0], heldRef.current[1])
      // 位置/镜头平滑跟随
      const a = animRef.current
      a.x += (st.px - a.x) * 0.38
      a.y += (st.py - a.y) * 0.38
      const camTarget = Math.max(-1, Math.min(st.cfg.rows - VIEW_ROWS + 1, st.py - 4))
      a.cam += (camTarget - a.cam) * 0.22
      if (shakeRef.current > 0) shakeRef.current--
      particlesRef.current = particlesRef.current.filter((p) => {
        p.x += p.vx
        p.y += p.vy
        p.vy += 0.16
        p.life--
        return p.life > 0
      })
      frameRef.current = frame
      setTick((t) => t + 1)
    }, 50)
    return () => clearInterval(timer)
  }, [])
  function restart(lv: number) {
    stateRef.current = makeDigState(lv)
    animRef.current = { x: stateRef.current.px, y: stateRef.current.py, cam: -1 }
    particlesRef.current = []
    heldRef.current = null
    clearedRef.current = false
    pausedRef.current = false
    setPaused(false)
    setMsg("")
    setTick((t) => t + 1)
    feedback("pop")
  }

  const pressLayer = (dx: number, dy: number) => (
    <VStack
      frame={{ width: 76, height: 64 }}
      background={{ style: "rgba(0,0,0,0.001)", shape: { type: "rect", cornerRadius: 18 } }}
      onLongPressGesture={{
        minDuration: 200,
        perform: () => {
          heldRef.current = [dx, dy]
        },
        onPressingChanged: (pressing: boolean) => {
          if (pressing) doStep(dx, dy)
          else if (heldRef.current && heldRef.current[0] === dx && heldRef.current[1] === dy) heldRef.current = null
        },
      }}
    >
      <VStack frame={{ width: 76, height: 64 }}>
        <Text font={1} foregroundStyle="rgba(0,0,0,0)" lineLimit={1}>
          ·
        </Text>
      </VStack>
    </VStack>
  )

  const dirBtn = (symbol: string, label: string, dx: number, dy: number) => (
    <VStack
      spacing={1}
      frame={{ width: 76, height: 64 }}
      background={{ style: pal.chip, shape: { type: "rect", cornerRadius: 18 } }}
      overlay={pressLayer(dx, dy)}
    >
      <VStack spacing={1} frame={{ width: 76, height: 64 }}>
        <Text font={24} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1} frame={{ width: 76 }} multilineTextAlignment="center">
          {symbol}
        </Text>
        <Text font={11} foregroundStyle={pal.sub} lineLimit={1} frame={{ width: 76 }} multilineTextAlignment="center">
          {label}
        </Text>
      </VStack>
    </VStack>
  )

  const stat = (label: string, value: string, color?: string) => (
    <VStack spacing={2} frame={{ width: 74 }}>
      <Text font={12} foregroundStyle={pal.sub} lineLimit={1} frame={{ width: 74 }} multilineTextAlignment="center">
        {label}
      </Text>
      <Text font={18} fontWeight="bold" foregroundStyle={color || pal.text} lineLimit={1} frame={{ width: 74 }} multilineTextAlignment="center">
        {value}
      </Text>
    </VStack>
  )

  const hearts = "♥".repeat(Math.max(0, s.hearts)) + "♡".repeat(Math.max(0, 3 - s.hearts))
  const fuelFrac = Math.max(0, Math.min(1, s.fuel / s.cfg.fuel))
  const coinDone = s.coins >= s.cfg.target


  if (view === "levels") {
    const rows: number[][] = []
    for (let i = 0; i < DIG_MAX_LEVEL; i += 5) rows.push(Array.from({ length: 5 }, (_, j) => i + j + 1))
    return (
      <Screen pal={pal} title={L("挖宝藏 · 选关", "挖寶藏 · 選關", "Treasure Dig · Levels")} onBack={() => setView("game")}>
        <GlassCard pal={pal} padding={18}>
          <Text font={20} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
            {L("⛏️ 钻头车寻宝", "⛏️ 鑽頭車尋寶", "⛏️ Drill-Car Treasure Hunt")}
          </Text>
          <Text font={14} foregroundStyle={pal.sub} lineLimit={3} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
            {L(
              "开着钻头车钻进地下截面，挖金币、钻石和宝箱，躲开大便炸弹与假金币陷阱。挖够金币，钻到最底层打开宝藏门！100 关越挖越深、目标越高、机关越密。",
              "開著鑽頭車鑽進地下截面，挖金幣、鑽石和寶箱，躲開大便炸彈與假金幣陷阱。挖夠金幣，鑽到最底層打開寶藏門！100 關越挖越深、目標越高、機關越密。",
              "Drive your drill car underground, dig up coins, diamonds and chests, and dodge poop bombs and fake-coin traps. Collect enough coins and open the gate at the very bottom! 100 levels, deeper and harder as you go.",
            )}
          </Text>
          {[
            ["🪙", L("金币 +10 · 钻石 +30 · 宝箱 +80", "金幣 +10 · 鑽石 +30 · 寶箱 +80", "Coin +10 · Diamond +30 · Chest +80")],
            ["💩", L("大便炸弹：扣 1 爱心、15 金币", "大便炸彈：扣 1 愛心、15 金幣", "Poop bomb: -1 heart, -15 coins")],
            ["🪤", L("假金币陷阱：有裂纹，扣金币和燃料", "假金幣陷阱：有裂紋，扣金幣和燃料", "Fake coin trap: cracked, costs coins & fuel")],
            ["🪨", L("硬岩石：要挖两下，更耗燃料", "硬岩石：要挖兩下，更耗燃料", "Hard rock: two hits, more fuel")],
            ["⛽", L("燃料桶 +30 · 爱心 +1 生命", "燃料桶 +30 · 愛心 +1 生命", "Fuel can +30 · Heart +1 life")],
          ].map(([icon, text]) => (
            <HStack key={text} spacing={12} alignment="center" frame={{ maxWidth: "infinity" }}>
              <Text font={20} lineLimit={1} frame={{ width: 30 }} multilineTextAlignment="center">
                {icon}
              </Text>
              <Text font={14} foregroundStyle={pal.sub} lineLimit={2}>
                {text}
              </Text>
              <Spacer />
            </HStack>
          ))}
        </GlassCard>
        <Text font={13} foregroundStyle={pal.sub} lineLimit={2} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
          {L(
            `已通关 ${cleared}/100 关。100 关全开，可以直接挑战后面的难度。`,
            `已通關 ${cleared}/100 關。100 關全開，可以直接挑戰後面的難度。`,
            `Cleared ${cleared}/100. All 100 levels open — jump straight to the harder ones.`,
          )}
        </Text>
        {rows.map((row, ri) => (
          <HStack key={ri} spacing={12} frame={{ maxWidth: "infinity" }}>
            <Spacer />
            {row.map((lv) => {
              const done = lv <= cleared
              const isNext = lv === Math.min(DIG_MAX_LEVEL, cleared + 1) && cleared < DIG_MAX_LEVEL
              return (
                <VStack
                  key={lv}
                  spacing={2}
                  frame={{ width: 58, height: 58 }}
                  background={{
                    style: done ? "#12B76A" : isNext ? pal.accent : pal.card,
                    shape: { type: "rect", cornerRadius: 16 },
                  }}
                  glassEffect={{ glass: UIGlass.regular().interactive(), shape: { type: "rect", cornerRadius: 16 } } as any}
                  overlay={
                    <HitLayer
                      radius={16}
                      width={58}
                      height={58}
                      action={() => {
                        restart(lv)
                        setView("game")
                      }}
                    />
                  }
                >
                  <VStack spacing={2} frame={{ width: 58, height: 58 }}>
                    <Text
                      font={18}
                      fontWeight="bold"
                      foregroundStyle={done || isNext ? "#FFFFFF" : pal.text}
                      lineLimit={1}
                      frame={{ width: 58 }}
                      multilineTextAlignment="center"
                    >
                      {done ? `✓ ${lv}` : String(lv)}
                    </Text>
                    <Text
                      font={10}
                      foregroundStyle={done || isNext ? "rgba(255,255,255,0.85)" : pal.faint}
                      lineLimit={1}
                      frame={{ width: 58 }}
                      multilineTextAlignment="center"
                    >
                      {`¥${levelConfig(lv).target}`}
                    </Text>
                  </VStack>
                </VStack>
              )
            })}
            <Spacer />
          </HStack>
        ))}
      </Screen>
    )
  }

  return (
    <Screen pal={pal} title={L(`挖宝藏 · 第 ${s.cfg.level} 关`, `挖寶藏 · 第 ${s.cfg.level} 關`, `Treasure Dig · Lv.${s.cfg.level}`)} onBack={onBack}>
      <GlassCard pal={pal} padding={12}>
        <HStack spacing={4} frame={{ maxWidth: "infinity" }}>
          <Spacer />
          {stat(L("金币", "金幣", "Coins"), `${s.coins}/${s.cfg.target}`, coinDone ? "#12B76A" : "#D9930D")}
          {stat(L("深度", "深度", "Depth"), s.py < 0 ? "0m" : `${(s.py + 1) * 2}m`)}
          {stat(L("生命", "生命", "Lives"), hearts, "#FF5C7A")}
          <VStack spacing={5} frame={{ width: 84 }}>
            <Text font={12} foregroundStyle={pal.sub} lineLimit={1} frame={{ width: 84 }} multilineTextAlignment="center">
              {L(`燃料 ${s.fuel}`, `燃料 ${s.fuel}`, `Fuel ${s.fuel}`)}
            </Text>
            <VStack frame={{ width: 76, height: 10 }} background={{ style: pal.chip, shape: { type: "rect", cornerRadius: 999 } }}>
              <HStack frame={{ width: 76 }}>
                <VStack
                  frame={{ width: Math.max(0, 76 * fuelFrac), height: 10 }}
                  background={{
                    style: fuelFrac < 0.22 ? "#E84C3D" : fuelFrac < 0.45 ? "#FFB703" : "#12B76A",
                    shape: { type: "rect", cornerRadius: 999 },
                  }}
                />
                <Spacer />
              </HStack>
            </VStack>
          </VStack>
          <Spacer />
        </HStack>
        <Text
          font={13}
          fontWeight="semibold"
          foregroundStyle={coinDone ? "#12B76A" : pal.sub}
          lineLimit={1}
          frame={{ maxWidth: "infinity" }}
          multilineTextAlignment="center"
        >
          {coinDone
            ? L("金币够了，去最底层开宝藏门！", "金幣夠了，去最底層開寶藏門！", "Enough coins — head to the gate at the bottom!")
            : L(
                `再挖 ${s.cfg.target - s.coins} 金币，然后去最底层开宝藏门`,
                `再挖 ${s.cfg.target - s.coins} 金幣，然後去最底層開寶藏門`,
                `Dig ${s.cfg.target - s.coins} more coins, then open the gate at the bottom`,
              )}
        </Text>
      </GlassCard>

      {/* 舞台死尺寸居中：GeometryReader 在 ScrollView 里会被拉高导致 Canvas 纵向拉伸（真机实测格子变长方形），不用它 */}
      <HStack frame={{ maxWidth: "infinity", height: 377 }}>
        <Spacer />
        <ZStack
          frame={{ width: 339, height: 377 }}
          onDragGesture={{
            minDistance: 0,
            onChanged: (details: any) => {
              const tx = details.translation.width
              const ty = details.translation.height
              if (!swipeAnchorRef.current) swipeAnchorRef.current = { x: tx, y: ty }
              const dir = digSwipeDir(tx - swipeAnchorRef.current.x, ty - swipeAnchorRef.current.y)
              if (dir) {
                swipeAnchorRef.current = { x: tx, y: ty }
                doStep(dir[0], dir[1])
              }
            },
            onEnded: () => {
              swipeAnchorRef.current = null
            },
          }}
        >
          <Canvas
            frame={{ width: 339, height: 377 }}
            opaque={false}
            draw={(ctx: Ctx) => {
              ctx.save()
              ctx.scale(339 / STAGE_W, 339 / STAGE_W)
              drawStage(
                ctx,
                stateRef.current,
                animRef.current.cam,
                animRef.current.x,
                animRef.current.y,
                frameRef.current,
                particlesRef.current,
                shakeRef.current,
                pal.dark,
              )
              ctx.restore()
            }}
          />
        </ZStack>
        <Spacer />
      </HStack>

      <VStack frame={{ maxWidth: "infinity", height: 30 }}>
        {msg ? (
          <Text font={15} fontWeight="semibold" foregroundStyle={pal.text} lineLimit={1} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
            {msg}
          </Text>
        ) : null}
      </VStack>

      {s.phase === "clear" ? (
        <ResultBanner
          pal={pal}
          text={L("🎉 过关！", "🎉 過關！", "🎉 Level clear!")}
          sub={L(
            `金币 ${s.coins} · 剩余燃料 ${s.fuel} · 挖了 ${s.dugCount} 格`,
            `金幣 ${s.coins} · 剩餘燃料 ${s.fuel} · 挖了 ${s.dugCount} 格`,
            `Coins ${s.coins} · Fuel left ${s.fuel} · Dug ${s.dugCount} cells`,
          )}
        />
      ) : s.phase === "over" ? (
        <ResultBanner
          pal={pal}
          text={L("钻头车停下了", "鑽頭車停下了", "The drill car stops")}
          sub={L(
            `金币 ${s.coins}/${s.cfg.target} · 到达 ${(Math.max(0, s.py) + 1) * 2}m 深`,
            `金幣 ${s.coins}/${s.cfg.target} · 到達 ${(Math.max(0, s.py) + 1) * 2}m 深`,
            `Coins ${s.coins}/${s.cfg.target} · Reached ${(Math.max(0, s.py) + 1) * 2}m`,
          )}
        />
      ) : null}

      <PrimaryButton
        pal={pal}
        title={
          s.phase === "clear"
            ? s.cfg.level >= DIG_MAX_LEVEL
              ? L("🏆 100 关全部通关！", "🏆 100 關全部通關！", "🏆 All 100 levels clear!")
              : L("下一关", "下一關", "Next level")
            : s.phase === "over"
              ? L("重新挑战本关", "重新挑戰本關", "Retry level")
              : paused
                ? L("继续挖掘", "繼續挖掘", "Resume")
                : L("暂停", "暫停", "Pause")
        }
        action={() => {
          if (s.phase === "clear") {
            if (s.cfg.level < DIG_MAX_LEVEL) restart(s.cfg.level + 1)
            else onBack()
          } else if (s.phase === "over") {
            restart(s.cfg.level)
          } else {
            pausedRef.current = !paused
            setPaused(!paused)
            heldRef.current = null
            feedback(paused ? "pop" : "tap")
          }
        }}
      />

      <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
        <Spacer />
        {dirBtn("◀", L("左挖", "左挖", "Left"), -1, 0)}
        {dirBtn("▼", L("下挖", "下挖", "Dig"), 0, 1)}
        {dirBtn("▲", L("上行", "上行", "Up"), 0, -1)}
        {dirBtn("▶", L("右挖", "右挖", "Right"), 1, 0)}
        <Spacer />
      </HStack>

      <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
        <Spacer />
        <Chip pal={pal} title={L("重开本关", "重開本關", "Restart")} action={() => restart(s.cfg.level)} />
        <Chip pal={pal} title={L("选关", "選關", "Levels")} action={() => setView("levels")} />
        <Spacer />
      </HStack>

      <Hint
        pal={pal}
        text={L(
          "操作：点方向键挖一步、按住连续挖，也可以在舞台上滑动。金币 +10、钻石 +30、宝箱 +80；大便炸弹扣爱心，带裂纹的是假金币陷阱，硬岩石要挖两下。挖够金币后钻到最底层开宝藏门过关。",
          "操作：點方向鍵挖一步、按住連續挖，也可以在舞台上滑動。金幣 +10、鑽石 +30、寶箱 +80；大便炸彈扣愛心，帶裂紋的是假金幣陷阱，硬岩石要挖兩下。挖夠金幣後鑽到最底層開寶藏門過關。",
          "Tap a direction to dig one cell, hold to keep digging, or swipe on the stage. Coin +10, diamond +30, chest +80. Poop bombs cost a heart, cracked coins are traps, hard rock takes two hits. Collect enough coins, then open the gate at the very bottom.",
        )}
      />
    </Screen>
  )
}
