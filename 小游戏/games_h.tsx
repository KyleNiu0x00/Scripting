/**
 * games_h.tsx — 小游戏玩法组 H
 * 箭头逃脱（Kyle 2026-12-26 参考图委托，demo）：满屏折线箭头交错，
 * 点一支箭头，它沿箭头方向滑出棋盘；前方被别的箭头挡住就出不去，
 * 要按正确顺序把全部箭头清完。100 关种子固定生成、越往后越大越密；
 * 提示每关 2 次金光晕高亮，橡皮每关 3 次直接移除任意一支；
 * 2026-12-27 参考图改造：网格纸背景（# 开关）、多色箭头（调色板切换）、棋盘加大箭头变小。
 * 图形全部 Canvas 原创绘制，无素材无网络。全部文案三语；
 * 舞台死尺寸居中（GeometryReader 在 ScrollView 里会被拉高，真机教训，不用它）；
 * 点击层整格铺满（overlay 只撑子内容大小，子内容必须铺满 frame）。
 */

import { Canvas, HStack, Spacer, Text, VStack, ZStack, useEffect, useMemo, useRef, useState } from "scripting"
import { makeL, ToolProps, useSavedState } from "./theme"
import { Chip, GlassCard, Hint, HitLayer, PrimaryButton, ResultBanner, Screen } from "./ui"

type Props = ToolProps & { onBack?: () => void }
type Ctx = any

// === ARROW LOGIC START ===
export const ARROW_MAX_LEVEL = 100

export type ArrowPiece = {
  id: number
  cells: [number, number][] // 折线路径（尾→头），相邻格连通，箭头在末端
  dir: [number, number] // 箭头指向 = 最后一步方向
  colorIdx: number // 多色模式颜色下标（生成时图着色，相邻尽量不同色）
}
export type ArrowLevelCfg = {
  level: number
  cols: number
  rows: number
  target: number // 目标箭头数
  maxLen: number // 单支最长格数
}
export type ArrowLevel = { cfg: ArrowLevelCfg; arrows: ArrowPiece[] }

export function arrowLevelConfig(level: number): ArrowLevelCfg {
  const lv = Math.max(1, Math.min(ARROW_MAX_LEVEL, Math.floor(level)))
  const t = (lv - 1) / (ARROW_MAX_LEVEL - 1)
  // Kyle 2026-12-27 对比图批评：箭头要细密迷宫式、完全打乱。
  // 网格大幅加密：第 1 关 14×20 → 第 100 关 28×40（舞台死尺寸不变，格子约 23→12pt），
  // 单支 3~8 格、平均约 5.5 格，100 关约 200 支。
  const cols = Math.round((14 + t * 14) / 2) * 2 // 14 → 28 列（偶数）
  const rows = Math.round((20 + t * 20) / 2) * 2 // 20 → 40 行（偶数）
  const maxLen = 8 // 单支最长 8 格，禁止长直排排站
  const target = Math.max(8, Math.round((cols * rows) / 5.5)) // 铺满后的预估支数
  return { level: lv, cols, rows, target, maxLen }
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

const DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]
const keyOf = (x: number, y: number) => x + "," + y

/**
 * 挡路判定：从箭头格沿方向射线到棋盘边缘，返回第一个挡路箭头的 id，
 * 无挡路返回 null（可以滑出）。自身格子不算挡路。
 */
export function arrowBlocker(
  arrows: ArrowPiece[],
  arrow: ArrowPiece,
  cols: number,
  rows: number,
): number | null {
  const occ = new Map<string, number>()
  for (const a of arrows) {
    if (a.id === arrow.id) continue
    for (const [x, y] of a.cells) occ.set(keyOf(x, y), a.id)
  }
  const [hx, hy] = arrow.cells[arrow.cells.length - 1]
  let x = hx + arrow.dir[0]
  let y = hy + arrow.dir[1]
  while (x >= 0 && x < cols && y >= 0 && y < rows) {
    const hit = occ.get(keyOf(x, y))
    if (hit !== undefined) return hit
    x += arrow.dir[0]
    y += arrow.dir[1]
  }
  return null
}

/** 进度条填充宽 = 轨道宽 × 百分比（100% 时与轨道等宽） */
export function arrowProgressWidth(trackW: number, percent: number): number {
  const pct = Math.max(0, Math.min(100, percent))
  return (trackW * pct) / 100
}

/** 每关生命值：点到被挡住的箭头扣 1 颗心，扣完本关失败（Kyle 2026-12-26） */
export const ARROW_LIVES = 3
export function nextArrowLives(lives: number, event: "mistake" | "reset"): number {
  if (event === "reset") return ARROW_LIVES
  return Math.max(0, Math.min(ARROW_LIVES, lives) - 1)
}

/** 提示每关只有 2 次（Kyle 2026-12-27），重开/选关/过关重置 */
export const ARROW_HINTS = 2
export function nextArrowHints(hints: number, event: "use" | "reset"): number {
  if (event === "reset") return ARROW_HINTS
  return Math.max(0, Math.min(ARROW_HINTS, hints) - 1)
}

/**
 * 多色箭头（Kyle 2026-12-27 参考图）：红/橙/绿/蓝/紫五色，
 * 生成时按相邻关系图着色（贪心选邻居没用过的色），相邻尽量不同色；
 * 暗色模式用亮色变体。单色模式统一深蓝紫/浅紫。
 */
export const ARROW_COLORS_LIGHT = ["#E03131", "#F08C00", "#2B8A3E", "#1971C2", "#7048E8"]
export const ARROW_COLORS_DARK = ["#FF6B6B", "#FFA94D", "#51CF66", "#4DABF7", "#B197FC"]
export function arrowColor(colorIdx: number, dark: boolean, multi: boolean): string {
  if (!multi) return dark ? "#A5B4FC" : "#3B3B8F"
  const palette = dark ? ARROW_COLORS_DARK : ARROW_COLORS_LIGHT
  return palette[((colorIdx % palette.length) + palette.length) % palette.length]
}

/** 找一支当前能滑出的箭头（提示用），没有返回 null */
export function findRemovableArrow(
  arrows: ArrowPiece[],
  cols: number,
  rows: number,
): ArrowPiece | null {
  for (const a of arrows) {
    if (arrowBlocker(arrows, a, cols, rows) === null) return a
  }
  return null
}

export function arrowAtCell(arrows: ArrowPiece[], x: number, y: number): ArrowPiece | null {
  for (const a of arrows) {
    for (const [cx, cy] of a.cells) if (cx === x && cy === y) return a
  }
  return null
}

/**
 * 点按索引（动画卡顿优化）：剩余箭头变化时才重建一次，
 * 点按查格子 O(1)、查挡路 O(射线长)，不再每次点按全盘建 Map/扫描。
 */
export type ArrowIndex = { byCell: Int32Array; byId: Map<number, ArrowPiece>; cols: number; rows: number }
export function buildArrowIndex(arrows: ArrowPiece[], cols: number, rows: number): ArrowIndex {
  const byCell = new Int32Array(cols * rows).fill(-1)
  const byId = new Map<number, ArrowPiece>()
  for (const a of arrows) {
    byId.set(a.id, a)
    for (const [x, y] of a.cells) byCell[y * cols + x] = a.id
  }
  return { byCell, byId, cols, rows }
}
export function arrowAtCellFast(index: ArrowIndex, x: number, y: number): ArrowPiece | null {
  if (x < 0 || x >= index.cols || y < 0 || y >= index.rows) return null
  const id = index.byCell[y * index.cols + x]
  return id < 0 ? null : index.byId.get(id) ?? null
}
export function arrowBlockerFast(index: ArrowIndex, arrow: ArrowPiece): number | null {
  const [hx, hy] = arrow.cells[arrow.cells.length - 1]
  let x = hx + arrow.dir[0]
  let y = hy + arrow.dir[1]
  while (x >= 0 && x < index.cols && y >= 0 && y < index.rows) {
    const id = index.byCell[y * index.cols + x]
    if (id >= 0 && id !== arrow.id) return id
    x += arrow.dir[0]
    y += arrow.dir[1]
  }
  return null
}

/**
 * 点按容错（格子小到约 12pt 时用）：px/py 为格坐标系浮点位置，
 * 在落点周围 3×3 格的箭头里找折线离落点最近的一支——点到箭头线
 * 附近就算这支，不必精确点中它占的格子。
 */
export function arrowAtPoint(index: ArrowIndex, px: number, py: number): ArrowPiece | null {
  const cx = Math.floor(px)
  const cy = Math.floor(py)
  const candIds = new Set<number>()
  for (let y = cy - 1; y <= cy + 1; y++)
    for (let x = cx - 1; x <= cx + 1; x++) {
      if (x < 0 || x >= index.cols || y < 0 || y >= index.rows) continue
      const id = index.byCell[y * index.cols + x]
      if (id >= 0) candIds.add(id)
    }
  let best: ArrowPiece | null = null
  let bestDist = Infinity
  for (const id of candIds) {
    const a = index.byId.get(id)
    if (!a) continue
    for (let i = 1; i < a.cells.length; i++) {
      const ax = a.cells[i - 1][0] + 0.5
      const ay = a.cells[i - 1][1] + 0.5
      const bx = a.cells[i][0] + 0.5
      const by = a.cells[i][1] + 0.5
      const vx = bx - ax
      const vy = by - ay
      const tt = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)))
      const dx = px - (ax + vx * tt)
      const dy = py - (ay + vy * tt)
      const d = dx * dx + dy * dy
      if (d < bestDist) {
        bestDist = d
        best = a
      }
    }
  }
  return best ?? arrowAtCellFast(index, cx, cy)
}

/**
 * 关卡生成（细密迷宫 + 地狱级 + 保证有解，Kyle 2026-12-27 对比图批评后重做）：
 * 旧版蛇形路径 2-opt 翻折不足、切段太长，后期关卡是长直水平箭头排排站。
 * 新版：1) 棋盘加密到 14×20 → 28×40，分条带做 2×2 plaquette 翻转
 * 随机化 Hamiltonian 环——弯道率约 0.6、横竖混杂、100% 铺满；
 * 2) DP 切成 3~8 格短段（直段 ≤6 格），每段头为段内势最小端，
 * 势方向朝外侧角（左半朝左、右半朝右、上下交替），挡路箭头的势
 * 必更小 ⇒ 依赖图无环、保证有解；DP 成本重罚开局可出的段；
 * 3) 定向爬山（保持无环）压全程平均可选、打散清除顺序。
 * 种子由关卡号决定，同关每次一样。
 */
// 关卡生成结果模块级缓存：同一关只生成一次，进出选关/重开不重复生成
// （Kyle 2026-12-26 真机选关卡 5~10 秒：生成同步阻塞 + 无缓存）
const arrowLevelCache = new Map<number, ArrowLevel>()
export function isArrowLevelCached(level: number): boolean {
  return arrowLevelCache.has(arrowLevelConfig(level).level)
}
export function clearArrowLevelCache(): void {
  arrowLevelCache.clear()
}

export function generateArrows(level: number): ArrowLevel {
  const cfg = arrowLevelConfig(level)
  const cached = arrowLevelCache.get(cfg.level)
  if (cached) return cached
  const { cols, rows } = cfg
  const rng = mulberry32((cfg.level * 2654435761) ^ 0x9e3779b9)
  const n = cols * rows

  // 条带划分：左半条带箭头朝左、右半朝右，条带内上下交替（势函数方向对）。
  // 势 P：左+上 x+y / 左+下 x-y / 右+下 -x-y / 右+上 -x+y。
  const nStrips = cols <= 18 ? 2 : 4
  const bounds = Array.from({ length: nStrips + 1 }, (_, s) => Math.round((s * cols) / nStrips))
  const potential = Array.from({ length: nStrips }, (_, s) => {
    const left = s < nStrips / 2
    const up = s % 2 === 0
    return left
      ? up
        ? (x: number, y: number) => x + y
        : (x: number, y: number) => x - y
      : up
        ? (x: number, y: number) => -x + y
        : (x: number, y: number) => -x - y
  })

  // 单条带：2 行一组的环起步，2×2 plaquette 翻转随机化（局部翻转保持
  // 每格度数=2、100% 铺满），横竖占比用翻转偏置拉回 42%~58%。
  const buildStripCycles = (s: number): [number, number][][] => {
    const x0 = bounds[s]
    const w = bounds[s + 1] - bounds[s]
    const h = new Uint8Array(rows * (w - 1)) // h[y][x]: (x,y)-(x+1,y)
    const v = new Uint8Array((rows - 1) * w) // v[y][x]: (x,y)-(x,y+1)
    const H = (x: number, y: number) => y * (w - 1) + x
    const V = (x: number, y: number) => y * w + x
    for (let y = 0; y < rows; y++) for (let x = 0; x < w - 1; x++) h[H(x, y)] = 1
    for (let y = 0; y < rows; y += 2) {
      v[V(0, y)] = 1
      v[V(w - 1, y)] = 1
    }
    let horiz = rows * (w - 1)
    const nn = w * rows
    const iters = nn * 420
    for (let k = 0; k < iters; k++) {
      const x = Math.floor(rng() * (w - 1))
      const y = Math.floor(rng() * (rows - 1))
      const ht = h[H(x, y)]
      const hb = h[H(x, y + 1)]
      const vl = v[V(x, y)]
      const vr = v[V(x + 1, y)]
      if (ht && hb && !vl && !vr) {
        if (horiz / nn < 0.42 && rng() < 0.7) continue
        h[H(x, y)] = 0
        h[H(x, y + 1)] = 0
        v[V(x, y)] = 1
        v[V(x + 1, y)] = 1
        horiz -= 2
      } else if (vl && vr && !ht && !hb) {
        if (horiz / nn > 0.58 && rng() < 0.7) continue
        v[V(x, y)] = 0
        v[V(x + 1, y)] = 0
        h[H(x, y)] = 1
        h[H(x, y + 1)] = 1
        horiz += 2
      }
    }
    // 遍历环（翻转可能拆成多个环，每环单独切段）
    const seen = new Uint8Array(nn)
    const cycles: [number, number][][] = []
    const nbrs = (x: number, y: number): [number, number][] => {
      const r: [number, number][] = []
      if (x > 0 && h[H(x - 1, y)]) r.push([x - 1, y])
      if (x < w - 1 && h[H(x, y)]) r.push([x + 1, y])
      if (y > 0 && v[V(x, y - 1)]) r.push([x, y - 1])
      if (y < rows - 1 && v[V(x, y)]) r.push([x, y + 1])
      return r
    }
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < w; x++) {
        if (seen[y * w + x]) continue
        const cyc: [number, number][] = []
        let cur: [number, number] | undefined = [x, y]
        let prev: [number, number] | null = null
        do {
          seen[cur[1] * w + cur[0]] = 1
          cyc.push([cur[0] + x0, cur[1]])
          const nxt = nbrs(cur[0], cur[1]).find(
            (pt) => !prev || pt[0] !== prev[0] || pt[1] !== prev[1],
          )
          prev = cur
          cur = nxt
        } while (cur && !(cur[0] === x && cur[1] === y))
        cycles.push(cyc)
      }
    return cycles
  }

  // DP 切段：段长 3~8、直段 ≤6 格、一端为段内势最小（头），
  // 成本重罚「头在边界朝外」（开局可出），其次长度偏离与零弯道。
  // 返回定向好的段（尾→头），切不出来返回 null。
  const cutCycle = (
    cyc: [number, number][],
    p: (x: number, y: number) => number,
  ): [number, number][][] | null => {
    const L = cyc.length
    let bestParts: { c: [number, number][]; i: number; j: number }[] | null = null
    let bestCost = Infinity
    const attempts = L <= 24 ? L : 24
    for (let attempt = 0; attempt < attempts; attempt++) {
      const off = L <= 24 ? attempt : Math.floor(rng() * L)
      const c = cyc.slice(off).concat(cyc.slice(0, off))
      const pv = c.map(([x, y]) => p(x, y))
      const dp = new Array(L + 1).fill(Infinity)
      const from = new Array(L + 1).fill(-1)
      dp[0] = 0
      for (let i = 0; i < L; i++) {
        if (dp[i] === Infinity) continue
        for (let len = 3; len <= 8; len++) {
          const j = i + len
          if (j > L) continue
          let mn = Infinity
          for (let k = i; k < j; k++) if (pv[k] < mn) mn = pv[k]
          if (pv[i] !== mn && pv[j - 1] !== mn) continue
          let run = 2 // 当前直段格数（首两格）
          let bad = false
          let bendsSeg = 0
          for (let k = i + 2; k < j; k++) {
            const sameDir =
              c[k - 1][0] - c[k - 2][0] === c[k][0] - c[k - 1][0] &&
              c[k - 1][1] - c[k - 2][1] === c[k][1] - c[k - 1][1]
            if (sameDir) {
              run++
              if (run > 6) bad = true
            } else {
              run = 2
              bendsSeg++
            }
          }
          if (bad) continue
          const headAtStart = pv[i] <= pv[j - 1]
          const head = headAtStart ? c[i] : c[j - 1]
          const prev = headAtStart ? c[i + 1] : c[j - 2]
          const dx = head[0] - prev[0]
          const dy = head[1] - prev[1]
          const freeHead =
            head[0] + dx < 0 || head[0] + dx >= cols || head[1] + dy < 0 || head[1] + dy >= rows
              ? 1
              : 0
          const cost = freeHead * 100 + Math.abs(len - 5.5) * 1.5 - bendsSeg * 2 + (bendsSeg === 0 ? 6 : 0) + rng() * 2
          if (dp[i] + cost < dp[j]) {
            dp[j] = dp[i] + cost
            from[j] = i
          }
        }
      }
      if (dp[L] === Infinity || dp[L] >= bestCost) continue
      bestCost = dp[L]
      const parts: { c: [number, number][]; i: number; j: number }[] = []
      let j = L
      while (j > 0) {
        const i = from[j]
        parts.push({ c, i, j })
        j = i
      }
      parts.reverse()
      bestParts = parts
    }
    if (!bestParts) return null
    return bestParts.map(({ c, i, j }) => {
      const seg = c.slice(i, j)
      const headAtStart = p(seg[0][0], seg[0][1]) <= p(seg[seg.length - 1][0], seg[seg.length - 1][1])
      return headAtStart ? [...seg].reverse() : seg
    })
  }

  // 每段两向的依赖集合（射线上的其他箭头），占格固定只需算一次
  const depOptions = (segs: [number, number][][]): number[][][] => {
    const occ = new Int32Array(n).fill(-1)
    segs.forEach((seg, idx) => seg.forEach(([x, y]) => (occ[y * cols + x] = idx)))
    return segs.map((seg, idx) =>
      [false, true].map((flip) => {
        const cells = flip ? [...seg].reverse() : seg
        const head = cells[cells.length - 1]
        const prev = cells[cells.length - 2]
        const dx = head[0] - prev[0]
        const dy = head[1] - prev[1]
        const dep = new Set<number>()
        let x = head[0] + dx
        let y = head[1] + dy
        while (x >= 0 && x < cols && y >= 0 && y < rows) {
          const o = occ[y * cols + x]
          if (o >= 0 && o !== idx) dep.add(o)
          x += dx
          y += dy
        }
        return [...dep]
      }),
    )
  }

  type Eval = {
    stuck: number
    free0: number
    avgDep: number
    avgChoice: number
    corrSum: number
    jumpNorm: number
  }
  // 无分配热循环 evaluate：revOpts 预compute，Kahn 拓扑清除模拟，
  // 同时算开局可出/平均挡路/全程平均可选/顺序打散（跳跃+相关性）。
  const makeEvaluator = (depOpts: number[][][], centers: [number, number][]) => {
    const m = depOpts.length
    const revOpts: [number, number][][] = depOpts.map(() => [])
    depOpts.forEach((opts, i) =>
      opts.forEach((ds, flip) => ds.forEach((d) => revOpts[d].push([i, flip]))),
    )
    const remaining = new Int16Array(m)
    const queue = new Int16Array(m)
    return (flips: boolean[]): Eval => {
      let depTotal = 0
      let qHead = 0
      let qTail = 0
      for (let i = 0; i < m; i++) {
        const c = depOpts[i][flips[i] ? 1 : 0].length
        remaining[i] = c
        depTotal += c
        if (c === 0) queue[qTail++] = i
      }
      const free0 = qTail
      let removed = 0
      let choiceSum = 0
      let jump = 0
      let prevCx = 0
      let prevCy = 0
      let sumX = 0
      let sumX2 = 0
      let sumY = 0
      let sumXY = 0
      let sumYY = 0
      let sumY2 = 0
      let sumXY2 = 0
      let sumYY2 = 0
      while (qHead < qTail) {
        choiceSum += qTail - qHead
        const i = queue[qHead++]
        const stepIdx = removed++
        const cx = centers[i][0]
        const cy = centers[i][1]
        if (stepIdx > 0) jump += Math.abs(cx - prevCx) + Math.abs(cy - prevCy)
        prevCx = cx
        prevCy = cy
        sumX += stepIdx
        sumX2 += stepIdx * stepIdx
        sumY += cx
        sumXY += stepIdx * cx
        sumYY += cx * cx
        sumY2 += cy
        sumXY2 += stepIdx * cy
        sumYY2 += cy * cy
        const rev = revOpts[i]
        for (let k = 0; k < rev.length; k++) {
          const j = rev[k][0]
          if ((flips[j] ? 1 : 0) === rev[k][1] && --remaining[j] === 0) queue[qTail++] = j
        }
      }
      const stuck = m - removed
      const avgDep = depTotal / m
      const avgChoice = removed ? choiceSum / removed : 99
      let jumpNorm = 0
      let corrSum = 0
      if (!stuck && removed > 2) {
        jumpNorm = jump / (removed - 1) / (cols + rows)
        const corrOf = (sy: number, sxy: number, syy: number) => {
          const num = removed * sxy - sumX * sy
          const den = Math.sqrt((removed * sumX2 - sumX * sumX) * (removed * syy - sy * sy))
          return den ? num / den : 0
        }
        corrSum = Math.abs(corrOf(sumY, sumXY, sumYY)) + Math.abs(corrOf(sumY2, sumXY2, sumYY2))
      }
      return { stuck, free0, avgDep, avgChoice, corrSum, jumpNorm }
    }
  }

  // 生成尝试：势定向保证无环（stuck=0），切段失败/异常则换种子流重试（仍确定性）
  let chosen: { segs: [number, number][][]; flips: boolean[] } | null = null
  for (let attempt = 0; attempt < 8 && !chosen; attempt++) {
    const segs: [number, number][][] = []
    let cutOk = true
    for (let s = 0; s < nStrips && cutOk; s++) {
      for (const cyc of buildStripCycles(s)) {
        const parts = cutCycle(cyc, potential[s])
        if (!parts) {
          cutOk = false
          break
        }
        segs.push(...parts)
      }
    }
    if (!cutOk || segs.reduce((sum, seg) => sum + seg.length, 0) !== n) continue
    // 段序打乱：id 顺序不带条带/位置信息，清除顺序与提示选择不被 id 污染
    for (let i = segs.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      const tmp = segs[i]
      segs[i] = segs[j]
      segs[j] = tmp
    }
    const depOpts = depOptions(segs)
    const centers = segs.map(
      (seg) =>
        [
          seg.reduce((sum, c) => sum + c[0], 0) / seg.length,
          seg.reduce((sum, c) => sum + c[1], 0) / seg.length,
        ] as [number, number],
    )
    const evaluate = makeEvaluator(depOpts, centers)
    const flips = new Array(segs.length).fill(false) // 势定向（构造保证无环）
    let cur = evaluate(flips)
    if (cur.stuck > 0) continue
    // 定向爬山：翻转单支（保持无环）压全程平均可选、打散顺序；
    // 每轮随机抽 70 支试翻，取最优一支落地，无改进即停。
    const scoreOf = (e: Eval) =>
      -Math.max(0, e.free0 - 2) * 200 - e.avgChoice * 80 - e.corrSum * 160 + e.avgDep * 5 + e.jumpNorm * 160
    let curScore = scoreOf(cur)
    let bestFlips = [...flips]
    let bestScore = curScore
    const m = segs.length
    for (let round = 0; round < 220; round++) {
      let bestFlip = -1
      let bestEv: Eval | null = null
      let roundBest = curScore
      let escapeFlip = -1
      let escapeEv: Eval | null = null
      let escapeScore = -Infinity
      const candIdx = Array.from({ length: m }, (_, i) => i)
      for (let i = m - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1))
        const tmp = candIdx[i]
        candIdx[i] = candIdx[j]
        candIdx[j] = tmp
      }
      for (const i of candIdx.slice(0, 70)) {
        flips[i] = !flips[i]
        const ev = evaluate(flips)
        flips[i] = !flips[i]
        if (ev.stuck !== 0) continue
        const sc = scoreOf(ev)
        if (sc > roundBest + 0.01) {
          roundBest = sc
          bestFlip = i
          bestEv = ev
        } else if (sc > escapeScore && sc > curScore - 30) {
          escapeScore = sc
          escapeFlip = i
          escapeEv = ev
        }
      }
      if (bestFlip >= 0 && bestEv) {
        flips[bestFlip] = !flips[bestFlip]
        cur = bestEv
        curScore = roundBest
        if (curScore > bestScore) {
          bestScore = curScore
          bestFlips = [...flips]
        }
      } else if (escapeFlip >= 0 && escapeEv && round < 170) {
        // 退火逃逸：接受小幅变差跳出局部最优，最优快照最后恢复
        flips[escapeFlip] = !flips[escapeFlip]
        cur = escapeEv
        curScore = escapeScore
      } else break
    }
    for (let i = 0; i < m; i++) flips[i] = bestFlips[i]
    cur = evaluate(flips)
    if (cur.free0 >= 1 && cur.free0 <= 3) chosen = { segs, flips }
  }
  const final = chosen as { segs: [number, number][][]; flips: boolean[] }
  // 多色图着色：按 id 顺序贪心，相邻箭头（格子四邻接）尽量不同色，确定性
  const owner = new Int32Array(n).fill(-1)
  final.segs.forEach((seg, idx) => seg.forEach(([x, y]) => (owner[y * cols + x] = idx)))
  const colorIdxOf: number[] = new Array(final.segs.length).fill(0)
  const colorUse = [0, 0, 0, 0, 0]
  final.segs.forEach((seg, idx) => {
    const neighborColors = new Set<number>()
    for (const [x, y] of seg) {
      for (const [dx, dy] of DIRS) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue
        const o = owner[ny * cols + nx]
        if (o >= 0 && o < idx) neighborColors.add(colorIdxOf[o])
      }
    }
    let pick = -1
    for (let c = 0; c < 5; c++) {
      if (neighborColors.has(c)) continue
      if (pick < 0 || colorUse[c] < colorUse[pick]) pick = c
    }
    if (pick < 0) pick = idx % 5 // 五色全被邻居占满时兜底
    colorIdxOf[idx] = pick
    colorUse[pick]++
  })
  const result: ArrowLevel = {
    cfg,
    arrows: final.segs.map((seg, idx) => {
      const cells = final.flips[idx] ? [...seg].reverse() : seg
      const head = cells[cells.length - 1]
      const prev = cells[cells.length - 2]
      return {
        id: idx,
        cells,
        dir: [head[0] - prev[0], head[1] - prev[1]] as [number, number],
        colorIdx: colorIdxOf[idx],
      }
    }),
  }
  arrowLevelCache.set(cfg.level, result)
  return result
}
/**
 * 贪吃蛇式流动采样（Kyle 2026-12-26）：箭头折线尾→头按弧长参数化，
 * 头部前方沿 dir 直线延长。进度 t（格数）：身体每个采样点位于弧长
 * 位置 s+t 处，于是头部带头、身体一节节沿原折线跟随拐弯流动，
 * 尾巴最后沿延长线滑出——像贪吃蛇一样流动向前，而不是整支刚性平移。
 * 返回格坐标系采样点（尾→头）与头部当前切线方向；t=0 与原路径完全一致，
 * 被挡探头后 t 退回 0 即精确归位。
 */
export function sampleArrowPath(
  cells: [number, number][],
  dir: [number, number],
  t: number,
): { points: [number, number][]; headDir: [number, number] } {
  const L = cells.length - 1
  const pointAt = (s: number): [number, number] => {
    if (s <= 0) return [cells[0][0], cells[0][1]]
    if (s >= L) {
      const head = cells[cells.length - 1]
      return [head[0] + dir[0] * (s - L), head[1] + dir[1] * (s - L)]
    }
    const i = Math.floor(s)
    const f = s - i
    return [
      cells[i][0] + (cells[i + 1][0] - cells[i][0]) * f,
      cells[i][1] + (cells[i + 1][1] - cells[i][1]) * f,
    ]
  }
  const tangentAt = (s: number): [number, number] => {
    if (s >= L) return [dir[0], dir[1]]
    const i = Math.max(0, Math.min(L - 1, Math.floor(s)))
    return [cells[i + 1][0] - cells[i][0], cells[i + 1][1] - cells[i][1]]
  }
  const points: [number, number][] = []
  const step = 0.2
  for (let s = 0; s < L; s += step) points.push(pointAt(s + t))
  points.push(pointAt(L + t))
  return { points, headDir: tangentAt(L + t) }
}

/** 尾巴完全流出棋盘所需的 t：身体弧长 + 头部到边缘的延长距离 + 余量 */
export function arrowExitT(arrow: ArrowPiece, cols: number, rows: number): number {
  const [hx, hy] = arrow.cells[arrow.cells.length - 1]
  const ray =
    arrow.dir[0] === 1 ? cols - 0.5 - hx
    : arrow.dir[0] === -1 ? hx + 0.5
    : arrow.dir[1] === 1 ? rows - 0.5 - hy
    : hy + 0.5
  return arrow.cells.length - 1 + ray + 0.7
}

/** 被挡探头进度曲线：先流动前进约 0.6 格，再流动退回 0 精确归位 */
export function arrowProbeT(p: number): number {
  const peak = 0.6
  if (p <= 0) return 0
  if (p >= 1) return 0
  if (p < 0.4) {
    const q = p / 0.4
    return peak * (1 - Math.pow(1 - q, 3))
  }
  const q = (p - 0.4) / 0.6
  const ease = q < 0.5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2
  return peak * (1 - ease)
}
// === ARROW LOGIC END ===

// ============================================================
// Canvas 绘制：圆点底 + 深蓝紫折线箭头 / 高亮橙
// ============================================================

// 舞台死尺寸约 336×462 不变，格子随棋盘加密而变小（100 关 28×40 → 约 11.6pt）
function cellPx(cols: number, rows: number) {
  return Math.min(352 / cols, 462 / rows)
}

type Anim = {
  kind: "flow" | "probe" // flow=贪吃蛇式流动滑出；probe=被挡探头再流动归位
  id: number
  start: number
  dur: number
  blockerId: number | null
  exitT: number // flow 时尾巴完全出界所需的弧长进度（格）
}

// 单支箭头绘制：t=0 直接画原折线零采样；t>0 弧长采样流动（贪吃蛇式）
function drawOneArrow(ctx: Ctx, a: ArrowPiece, cell: number, color: string, t: number, width: number) {
  const sampled = t > 0 ? sampleArrowPath(a.cells, a.dir, t) : null
  const points = sampled ? sampled.points : a.cells
  const headDir = sampled ? sampled.headDir : a.dir
  ctx.beginPath()
  for (let i = 0; i < points.length; i++) {
    const px = points[i][0] * cell + cell / 2
    const py = points[i][1] * cell + cell / 2
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
  // 实心三角箭头，方向为头部当前切线（滑出延长段后保持出射方向）
  const head = points[points.length - 1]
  const hx = head[0] * cell + cell / 2
  const hy = head[1] * cell + cell / 2
  const [dx, dy] = headDir
  const tipX = hx + dx * cell * 0.34
  const tipY = hy + dy * cell * 0.34
  const baseX = hx - dx * cell * 0.04
  const baseY = hy - dy * cell * 0.04
  const px = -dy * cell * 0.25
  const py = dx * cell * 0.25
  ctx.beginPath()
  ctx.moveTo(tipX, tipY)
  ctx.lineTo(baseX + px, baseY + py)
  ctx.lineTo(baseX - px, baseY - py)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
}

/**
 * 静止层：底板+圆点+全部静止箭头（排除动画中的那支）。
 * 元素用 useMemo 缓存，动画帧不重建不重绘——旧版每帧全量重绘 40+ 支
 * 并逐支采样，是 Kyle 真机「箭头移动时卡顿」的主因。
 */
function drawStaticBoard(
  ctx: Ctx,
  cfg: ArrowLevelCfg,
  arrows: ArrowPiece[],
  cell: number,
  dark: boolean,
  excludeId: number | null,
  blockerId: number | null,
  highlightId: number | null,
  showGrid: boolean,
  multiColor: boolean,
) {
  const W = cfg.cols * cell
  const H = cfg.rows * cell
  ctx.beginPath()
  ctx.moveTo(18, 0)
  ctx.lineTo(W - 18, 0)
  ctx.quadraticCurveTo(W, 0, W, 18)
  ctx.lineTo(W, H - 18)
  ctx.quadraticCurveTo(W, H, W - 18, H)
  ctx.lineTo(18, H)
  ctx.quadraticCurveTo(0, H, 0, H - 18)
  ctx.lineTo(0, 18)
  ctx.quadraticCurveTo(0, 0, 18, 0)
  ctx.closePath()
  ctx.fillStyle = dark ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.55)"
  ctx.fill()

  if (showGrid) {
    // 网格纸背景（参考图）：浅蓝灰网格线，暗色模式低透明白
    ctx.strokeStyle = dark ? "rgba(165,180,252,0.16)" : "rgba(100,140,200,0.22)"
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let x = 1; x < cfg.cols; x++) {
      ctx.moveTo(x * cell + 0.5, 6)
      ctx.lineTo(x * cell + 0.5, H - 6)
    }
    for (let y = 1; y < cfg.rows; y++) {
      ctx.moveTo(6, y * cell + 0.5)
      ctx.lineTo(W - 6, y * cell + 0.5)
    }
    ctx.stroke()
  } else {
    // 关网格时保留格子极淡圆点：单路径批量填充
    ctx.fillStyle = dark ? "rgba(255,255,255,0.13)" : "rgba(59,59,143,0.13)"
    ctx.beginPath()
    for (let y = 0; y < cfg.rows; y++) {
      for (let x = 0; x < cfg.cols; x++) {
        const cx = x * cell + cell / 2
        const cy = y * cell + cell / 2
        ctx.moveTo(cx + 1.6, cy)
        ctx.arc(cx, cy, 1.6, 0, Math.PI * 2)
      }
    }
    ctx.fill()
  }

  const lw = Math.max(2, Math.min(3.6, cell * 0.17))
  ctx.lineCap = "round"
  ctx.lineJoin = "round"
  for (const a of arrows) {
    if (a.id === excludeId) continue
    const color = arrowColor(a.colorIdx, dark, multiColor)
    const isBlocker = blockerId === a.id
    const isHint = highlightId === a.id
    if (isBlocker || isHint) {
      // 高亮不靠变色（多色下会混淆）：先画粗光晕描边再画本体加粗
      // 挡路=红光晕，提示=金光晕，外圈再垫白/黑描边与任意箭头色区分
      drawOneArrow(ctx, a, cell, dark ? "rgba(0,0,0,0.85)" : "rgba(255,255,255,0.95)", 0, lw + 7)
      drawOneArrow(ctx, a, cell, isBlocker ? "#E03131" : "#F5B301", 0, lw + 4)
      drawOneArrow(ctx, a, cell, color, 0, lw + 1.2)
    } else {
      drawOneArrow(ctx, a, cell, color, 0, lw)
    }
  }
}

/** 动画层：每帧只画移动中的一支 */
function drawAnimLayer(
  ctx: Ctx,
  a: ArrowPiece,
  cell: number,
  anim: Anim,
  now: number,
  dark: boolean,
  multiColor: boolean,
) {
  const lw = Math.max(2, Math.min(3.6, cell * 0.17))
  ctx.lineCap = "round"
  ctx.lineJoin = "round"
  const p = Math.min(1, (now - anim.start) / anim.dur)
  const color = arrowColor(a.colorIdx, dark, multiColor)
  if (anim.kind === "flow") {
    drawOneArrow(ctx, a, cell, color, anim.exitT * Math.pow(p, 1.35), lw + 0.8)
  } else {
    // 探头归位：红光晕+本体加粗，与挡路高亮呼应
    const t = arrowProbeT(p)
    drawOneArrow(ctx, a, cell, dark ? "rgba(0,0,0,0.85)" : "rgba(255,255,255,0.95)", t, lw + 7)
    drawOneArrow(ctx, a, cell, "#E03131", t, lw + 4)
    drawOneArrow(ctx, a, cell, color, t, lw + 1.2)
  }
}

// ============================================================
// 组件
// ============================================================

export function ArrowGame({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [cleared, setCleared] = useSavedState("progress.arrow", 0)
  const [view, setView] = useState<"game" | "levels">("game")
  const clearedMaxRef = useRef(cleared)
  const feedbackRef = useRef(feedback)
  feedbackRef.current = feedback

  const [level, setLevel] = useState(() => Math.min(ARROW_MAX_LEVEL, cleared + 1))
  // 进关先切页显示「生成中」再延迟生成，避免同步生成冻住选关页（Kyle 真机卡 5~10 秒）
  const [loading, setLoading] = useState(true)
  const [board, setBoard] = useState<ArrowLevel | null>(null)
  const [remaining, setRemaining] = useState<ArrowPiece[]>([])
  const remainingRef = useRef(remaining)
  remainingRef.current = remaining
  const [erasers, setErasers] = useState(3)
  const [hints, setHints] = useState(ARROW_HINTS)
  const [showGrid, setShowGrid] = useSavedState<boolean>("arrow.showGrid", true)
  const [multiColor, setMultiColor] = useSavedState<boolean>("arrow.multiColor", true)
  const [lives, setLives] = useState(ARROW_LIVES)
  const livesRef = useRef(ARROW_LIVES)
  const [failed, setFailed] = useState(false)
  const [eraserMode, setEraserMode] = useState(false)
  const [msg, setMsg] = useState("")
  const animRef = useRef<Anim | null>(null)
  const indexRef = useRef<ArrowIndex | null>(null)
  const highlightRef = useRef<{ id: number; until: number } | null>(null)
  const timerRef = useRef<any>(null)
  const [, setTick] = useState(0)
  const tick = () => setTick((n) => n + 1)

  const genTimerRef = useRef<any>(null)
  useEffect(() => {
    startLevel(level)
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      if (genTimerRef.current) clearTimeout(genTimerRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const cfg = board ? board.cfg : arrowLevelConfig(level)
  const total = board ? board.arrows.length : 0
  const removedCount = total - remaining.length
  const percent = loading || total === 0 ? 0 : Math.floor((removedCount / total) * 100)
  const won = !loading && !!board && remaining.length === 0
  const cell = cellPx(cfg.cols, cfg.rows)
  const stageW = cfg.cols * cell
  const stageH = cfg.rows * cell

  function stopTimer() {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
  }

  function startLevel(lv: number) {
    stopTimer()
    if (genTimerRef.current) clearTimeout(genTimerRef.current)
    animRef.current = null
    highlightRef.current = null
    setLevel(lv)
    setView("game")
    const apply = (next: ArrowLevel) => {
      setBoard(next)
      setRemaining(next.arrows)
      remainingRef.current = next.arrows
      indexRef.current = buildArrowIndex(next.arrows, next.cfg.cols, next.cfg.rows)
      setErasers(3)
      setHints(nextArrowHints(0, "reset"))
      livesRef.current = nextArrowLives(0, "reset")
      setLives(livesRef.current)
      setFailed(false)
      setEraserMode(false)
      setMsg("")
      setLoading(false)
    }
    if (isArrowLevelCached(lv)) {
      apply(generateArrows(lv)) // 缓存命中即时进关
      return
    }
    // 未缓存：先切到关卡页显示生成中，下一帧再同步生成，不冻住选关页
    setLoading(true)
    setMsg(L("生成关卡中…", "生成關卡中…", "Generating level…"))
    genTimerRef.current = setTimeout(() => apply(generateArrows(lv)), 40)
  }

  function afterRemoval(next: ArrowPiece[]) {
    setRemaining(next)
    remainingRef.current = next
    indexRef.current = buildArrowIndex(next, cfg.cols, cfg.rows)
    if (next.length === 0) {
      feedbackRef.current("win")
      setMsg(L("全部箭头逃脱啦！", "全部箭頭逃脫啦！", "Every arrow escaped!"))
      if (level > clearedMaxRef.current) {
        clearedMaxRef.current = level
        setCleared(level)
      }
    }
  }

  function runAnim(anim: Anim, onDone: () => void) {
    stopTimer()
    animRef.current = anim
    tick()
    timerRef.current = setInterval(() => {
      if (Date.now() - anim.start >= anim.dur) {
        stopTimer()
        animRef.current = null
        onDone()
      }
      tick()
    }, 24)
  }

  function tapAt(px: number, py: number) {
    if (loading || animRef.current || failed || remainingRef.current.length === 0) return // 生成中/动画/失败/通关锁定点击
    const arrows = remainingRef.current
    const index = indexRef.current ?? buildArrowIndex(arrows, cfg.cols, cfg.rows)
    indexRef.current = index
    // 格子约 12pt：按落点找最近的箭头线，点线附近就算这支（容错）
    const arrow = arrowAtPoint(index, px, py)
    if (!arrow) return
    highlightRef.current = null

    if (eraserMode) {
      if (erasers <= 0) {
        feedbackRef.current("error")
        setMsg(L("橡皮用完了", "橡皮用完了", "No erasers left"))
        setEraserMode(false)
        return
      }
      feedbackRef.current("pop")
      const left = erasers - 1
      setErasers(left)
      if (left <= 0) setEraserMode(false)
      setMsg(
        L(`橡皮擦掉一支，还剩 ${left} 次`, `橡皮擦掉一支，還剩 ${left} 次`, `Erased one — ${left} left`),
      )
      afterRemoval(arrows.filter((a) => a.id !== arrow.id))
      return
    }

    const blocker = arrowBlockerFast(index, arrow)
    if (blocker === null) {
      feedbackRef.current("whoosh")
      if (msg) setMsg("") // 无消息时不触发多余重渲染，动画首帧更快
      const exitT = arrowExitT(arrow, cfg.cols, cfg.rows)
      runAnim(
        {
          kind: "flow",
          id: arrow.id,
          start: Date.now(),
          dur: Math.max(350, Math.min(600, 280 + exitT * 42)),
          blockerId: null,
          exitT,
        },
        () => afterRemoval(remainingRef.current.filter((a) => a.id !== arrow.id)),
      )
    } else {
      feedbackRef.current("error")
      livesRef.current = nextArrowLives(livesRef.current, "mistake")
      setLives(livesRef.current)
      const left = livesRef.current
      setMsg(
        left > 0
          ? L(
              `前面被挡住了，先清掉红色光晕那支（扣 1 颗心，还剩 ${left} 颗）`,
              `前面被擋住了，先清掉紅色光暈那支（扣 1 顆心，還剩 ${left} 顆）`,
              `Blocked — clear the red-glowing one first (-1 heart, ${left} left)`,
            )
          : L("心扣完了，本关失败", "心扣完了，本關失敗", "Out of hearts — level failed"),
      )
      runAnim(
        { kind: "probe", id: arrow.id, start: Date.now(), dur: 380, blockerId: blocker, exitT: 0 },
        () => {
          if (livesRef.current <= 0) {
            feedbackRef.current("error")
            setFailed(true)
          }
        },
      )
    }
  }

  function useHint() {
    if (loading || animRef.current || failed) return
    if (hints <= 0) {
      feedbackRef.current("error")
      setMsg(L("提示用完了，每关只有 2 次", "提示用完了，每關只有 2 次", "No hints left — 2 per level"))
      return
    }
    const index = indexRef.current ?? buildArrowIndex(remainingRef.current, cfg.cols, cfg.rows)
    indexRef.current = index
    let target: ArrowPiece | null = null
    for (const a of remainingRef.current) {
      if (arrowBlockerFast(index, a) === null) { target = a; break }
    }
    if (!target) {
      feedbackRef.current("error")
      setMsg(L("没有能直接滑出的，用橡皮吧", "沒有能直接滑出的，用橡皮吧", "Nothing can slide out — try the eraser"))
      return
    }
    feedbackRef.current("tap")
    const hintsLeft = nextArrowHints(hints, "use")
    setHints(hintsLeft)
    highlightRef.current = { id: target.id, until: Date.now() + 1600 }
    setMsg(
      L(
        `金色光晕这支现在能滑出（提示还剩 ${hintsLeft} 次）`,
        `金色光暈這支現在能滑出（提示還剩 ${hintsLeft} 次）`,
        `The gold-glowing one can slide out now (${hintsLeft} hints left)`,
      ),
    )
    tick()
    stopTimer()
    timerRef.current = setInterval(() => {
      if (highlightRef.current && Date.now() > highlightRef.current.until) {
        highlightRef.current = null
        stopTimer()
        tick()
      }
    }, 200)
  }

  const highlightId =
    highlightRef.current && Date.now() < highlightRef.current.until ? highlightRef.current.id : null
  const tapAtRef = useRef(tapAt)
  tapAtRef.current = tapAt
  const animNow = animRef.current
  const staticCanvas = useMemo(
    () => (
      <Canvas
        frame={{ width: stageW, height: stageH }}
        opaque={false}
        draw={(ctx: Ctx) =>
          drawStaticBoard(
            ctx,
            cfg,
            remaining,
            cell,
            pal.dark,
            animNow ? animNow.id : null,
            animNow ? animNow.blockerId : null,
            highlightId,
            showGrid,
            multiColor,
          )
        }
      />
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [remaining, animNow?.id, animNow?.blockerId, highlightId, cfg.cols, cfg.rows, cell, pal.dark, stageW, stageH, showGrid, multiColor],
  )

  if (view === "levels") {
    const rows: number[][] = []
    for (let i = 0; i < ARROW_MAX_LEVEL; i += 5) {
      rows.push(Array.from({ length: 5 }, (_, j) => i + j + 1))
    }
    return (
      <Screen
        pal={pal}
        title={L("箭头逃脱 · 选关", "箭頭逃脫 · 選關", "Arrow Escape · Levels")}
        onBack={() => setView("game")}
      >
        <GlassCard pal={pal} padding={18}>
          <Text font={20} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
            {L("🏹 箭头逃脱", "🏹 箭頭逃脫", "🏹 Arrow Escape")}
          </Text>
          <Text font={14} foregroundStyle={pal.sub} lineLimit={3} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
            {L(
              "点一支箭头，它沿箭头方向滑出棋盘；前方被别的箭头挡住就出不去。看准顺序，把全部箭头清完！100 关越往后棋盘越大、箭头越密。",
              "點一支箭頭，它沿箭頭方向滑出棋盤；前方被別的箭頭擋住就出不去。看準順序，把全部箭頭清完！100 關越往後棋盤越大、箭頭越密。",
              "Tap an arrow and it slides out along its direction — unless another arrow blocks the way. Find the right order and clear them all! 100 levels, bigger and denser as you go.",
            )}
          </Text>
          {[
            ["👆", L("点箭头任意部位，它就往箭头方向滑", "點箭頭任意部位，它就往箭頭方向滑", "Tap any part of an arrow to slide it")],
            ["🚧", L("被挡住会探头再退回原位，挡路的那支亮红光晕", "被擋住會探頭再退回原位，擋路的那支亮紅光暈", "Blocked arrows poke forward and flow back; the blocker glows red")],
            ["💡", L("提示：每关 2 次，金光晕高亮一支现在能滑出的箭头", "提示：每關 2 次，金光暈高亮一支現在能滑出的箭頭", "Hint: 2 per level, gold-glow highlights one that can escape now")],
            ["🧽", L("橡皮：每关 3 次，直接移除任意一支", "橡皮：每關 3 次，直接移除任意一支", "Eraser: 3 per level, remove any arrow")],
            ["❤️", L("每关 3 颗心，点到被挡住的箭头扣 1 颗，扣完失败重开", "每關 3 顆心，點到被擋住的箭頭扣 1 顆，扣完失敗重開", "3 hearts per level; tapping a blocked arrow costs one")],
            ["🎨", L("# 开关网格线，调色板切换多色/单色箭头", "# 開關網格線，調色板切換多色/單色箭頭", "# toggles grid lines; palette switches multi/mono colors")],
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
              const isNext = lv === Math.min(ARROW_MAX_LEVEL, cleared + 1) && cleared < ARROW_MAX_LEVEL
              const c = arrowLevelConfig(lv)
              return (
                <VStack
                  key={lv}
                  spacing={2}
                  frame={{ width: 58, height: 58 }}
                  background={{
                    style: done ? "#12B76A" : isNext ? pal.accent : pal.card,
                    shape: { type: "rect", cornerRadius: 16 },
                  }}
                  overlay={
                    <HitLayer
                      radius={16}
                      width={58}
                      height={58}
                      action={() => startLevel(lv)}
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
                      {`${c.cols}×${c.rows}`}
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
    <Screen
      pal={pal}
      title={L(`箭头逃脱 · 第 ${level} 关`, `箭頭逃脫 · 第 ${level} 關`, `Arrow Escape · Lv.${level}`)}
      onBack={onBack ?? (() => {})}
    >
      <GlassCard pal={pal} padding={12}>
        <HStack spacing={10} alignment="center" frame={{ maxWidth: "infinity" }}>
          <Text font={15} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1}>
            {L(`关卡 ${level}`, `關卡 ${level}`, `Level ${level}`)}
          </Text>
          <Text font={15} lineLimit={1}>
            {"❤️".repeat(lives) + "🤍".repeat(ARROW_LIVES - lives)}
          </Text>
          <Spacer />
          <Text font={15} fontWeight="bold" foregroundStyle={pal.accent} lineLimit={1}>
            {`${percent}%`}
          </Text>
          <Text font={13} foregroundStyle={pal.sub} lineLimit={1}>
            {L(`还剩 ${remaining.length} 支`, `還剩 ${remaining.length} 支`, `${remaining.length} left`)}
          </Text>
        </HStack>
        {/* 进度条用 Canvas 按实际 size.width 画：GeometryReader 量宽真机不可靠，100% 仍差一截（Kyle 两次截图） */}
        <Canvas
          frame={{ maxWidth: "infinity", height: 10 }}
          opaque={false}
          draw={(ctx: Ctx, size: any) => {
            const w = size.width
            const h = size.height
            const r = h / 2
            const track = pal.chip
            const roundBar = (width: number, color: string) => {
              if (width <= 0) return
              const rr = Math.min(r, width / 2)
              ctx.beginPath()
              ctx.moveTo(rr, 0)
              ctx.lineTo(width - rr, 0)
              ctx.quadraticCurveTo(width, 0, width, rr)
              ctx.lineTo(width, h - rr)
              ctx.quadraticCurveTo(width, h, width - rr, h)
              ctx.lineTo(rr, h)
              ctx.quadraticCurveTo(0, h, 0, h - rr)
              ctx.lineTo(0, rr)
              ctx.quadraticCurveTo(0, 0, rr, 0)
              ctx.closePath()
              ctx.fillStyle = color
              ctx.fill()
            }
            roundBar(w, track)
            roundBar(arrowProgressWidth(w, percent), "#F59E0B")
          }}
        />
      </GlassCard>

      {loading ? (
        <VStack frame={{ maxWidth: "infinity", height: stageH }} spacing={12}>
          <Text font={34} lineLimit={1} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
            🏹
          </Text>
          <Text font={16} fontWeight="semibold" foregroundStyle={pal.sub} lineLimit={1} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
            {L("生成关卡中…", "生成關卡中…", "Generating level…")}
          </Text>
        </VStack>
      ) : null}
      {/* 舞台死尺寸居中：GeometryReader 在 ScrollView 里会被拉高导致 Canvas 纵向拉伸，不用它 */}
      {loading ? null : (
      <HStack frame={{ maxWidth: "infinity", height: stageH }}>
        <Spacer />
        <ZStack frame={{ width: stageW, height: stageH }}>
          {staticCanvas}
          {animRef.current ? (
            <Canvas
              frame={{ width: stageW, height: stageH }}
              opaque={false}
              draw={(ctx: Ctx) => {
                const anim = animRef.current
                if (!anim) return
                const moving = remainingRef.current.find((a) => a.id === anim.id)
                if (moving) drawAnimLayer(ctx, moving, cell, anim, Date.now(), pal.dark, multiColor)
              }}
            />
          ) : null}
          {/* 单层手势覆盖接点按（棋盘加密到 28×40 后整格点击网格有 1120 格视图节点，
              渲染/动画都会卡）：拖动手势位移小判为点按，落点换算格坐标后找最近箭头线 */}
          <VStack
            frame={{ width: stageW, height: stageH }}
            background={{ style: "rgba(0,0,0,0.001)", shape: { type: "rect", cornerRadius: 18 } }}
            onDragGesture={{
              minDistance: 0,
              onChanged: () => {},
              onEnded: (details: any) => {
                const dx = details.translation?.width ?? 0
                const dy = details.translation?.height ?? 0
                if (Math.abs(dx) > 12 || Math.abs(dy) > 12) return // 滑动不是点按
                const loc = details.startLocation ?? details.location
                if (!loc) return
                tapAtRef.current(loc.x / cell, loc.y / cell)
              },
            }}
          />
        </ZStack>
        <Spacer />
      </HStack>
      )}

      <VStack frame={{ maxWidth: "infinity", height: 30 }}>
        {msg ? (
          <Text font={15} fontWeight="semibold" foregroundStyle={pal.text} lineLimit={1} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
            {msg}
          </Text>
        ) : null}
      </VStack>

      {failed ? (
        <ResultBanner
          pal={pal}
          text={L("💔 本关失败", "💔 本關失敗", "💔 Level failed")}
          sub={L(
            "3 颗心扣完了，重新挑战本关",
            "3 顆心扣完了，重新挑戰本關",
            "All 3 hearts gone — try this level again",
          )}
        />
      ) : null}

      {failed ? (
        <PrimaryButton
          pal={pal}
          title={L("重新挑战", "重新挑戰", "Try again")}
          action={() => startLevel(level)}
        />
      ) : null}

      {won ? (
        <ResultBanner
          pal={pal}
          text={L("🎉 过关！", "🎉 過關！", "🎉 Level clear!")}
          sub={L(
            `${total} 支箭头全部逃脱`,
            `${total} 支箭頭全部逃脫`,
            `All ${total} arrows escaped`,
          )}
        />
      ) : null}

      {won ? (
        <PrimaryButton
          pal={pal}
          title={
            level >= ARROW_MAX_LEVEL
              ? L("🏆 100 关全部通关！", "🏆 100 關全部通關！", "🏆 All 100 levels clear!")
              : L("下一关", "下一關", "Next level")
          }
          action={() => {
            if (level < ARROW_MAX_LEVEL) startLevel(level + 1)
            else if (onBack) onBack()
          }}
        />
      ) : null}

      <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
        <Spacer />
        <Chip
          pal={pal}
          title={L(`💡 提示 ×${hints}`, `💡 提示 ×${hints}`, `💡 Hint ×${hints}`)}
          selected={hints > 0}
          action={useHint}
        />
        <Chip
          pal={pal}
          title={L(`🧽 橡皮 ×${erasers}`, `🧽 橡皮 ×${erasers}`, `🧽 Eraser ×${erasers}`)}
          selected={eraserMode}
          action={() => {
            if (erasers <= 0) {
              feedback("error")
              setMsg(L("橡皮用完了", "橡皮用完了", "No erasers left"))
              return
            }
            setEraserMode(!eraserMode)
            feedback("tap")
            setMsg(
              eraserMode
                ? ""
                : L("橡皮模式：点任意一支直接擦掉", "橡皮模式：點任意一支直接擦掉", "Eraser mode: tap any arrow to remove it"),
            )
          }}
        />
        <Chip pal={pal} title={L("重开本关", "重開本關", "Restart")} action={() => startLevel(level)} />
        <Chip pal={pal} title={L("选关", "選關", "Levels")} action={() => setView("levels")} />
        <Spacer />
      </HStack>
      {/* 参考图底部按钮：# 网格线开关 / 调色板多色-单色切换，状态保存 */}
      <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
        <Spacer />
        <Chip
          pal={pal}
          title={L("# 网格", "# 網格", "# Grid")}
          selected={showGrid}
          action={() => {
            setShowGrid(!showGrid)
            feedback("tap")
            setMsg(
              showGrid
                ? L("网格线已关", "網格線已關", "Grid lines off")
                : L("网格线已开", "網格線已開", "Grid lines on"),
            )
          }}
        />
        <Chip
          pal={pal}
          title={multiColor ? L("🎨 多色", "🎨 多色", "🎨 Colors") : L("🎨 单色", "🎨 單色", "🎨 Mono")}
          selected={multiColor}
          action={() => {
            setMultiColor(!multiColor)
            feedback("tap")
            setMsg(
              multiColor
                ? L("已切换单色箭头", "已切換單色箭頭", "Mono-color arrows")
                : L("已切换多色箭头", "已切換多色箭頭", "Multi-color arrows"),
            )
          }}
        />
        <Spacer />
      </HStack>

      <Hint
        pal={pal}
        text={L(
          "操作：点一支箭头，它沿箭头方向滑出棋盘；前方被别的箭头挡住就出不去，挡路的那支亮红光晕。看准顺序清完全部箭头。每关 3 颗心，点到被挡住的箭头扣 1 颗，扣完本关失败。提示每关 2 次，金光晕高亮一支现在可滑出的；橡皮每关 3 次可直接移除任意一支。底部 # 开关网格线，调色板切换多色/单色。",
          "操作：點一支箭頭，它沿箭頭方向滑出棋盤；前方被別的箭頭擋住就出不去，擋路的那支亮紅光暈。看準順序清完全部箭頭。每關 3 顆心，點到被擋住的箭頭扣 1 顆，扣完本關失敗。提示每關 2 次，金光暈高亮一支現在可滑出的；橡皮每關 3 次可直接移除任意一支。底部 # 開關網格線，調色板切換多色/單色。",
          "Tap an arrow and it slides out along its direction. If another arrow blocks the way, the blocker glows red. Clear every arrow in the right order. You have 3 hearts per level; tapping a blocked arrow costs one, and losing all 3 fails the level. Hint: 2 per level, gold-glow highlights one that can escape now; the eraser removes any arrow, 3 times per level. # toggles grid lines; the palette switches multi/mono colors.",
        )}
      />
    </Screen>
  )
}
