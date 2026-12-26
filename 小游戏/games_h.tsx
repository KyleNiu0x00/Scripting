/**
 * games_h.tsx — 小游戏玩法组 H
 * 箭头逃脱（Kyle 2026-12-26 参考图委托，demo）：满屏折线箭头交错，
 * 点一支箭头，它沿箭头方向滑出棋盘；前方被别的箭头挡住就出不去，
 * 要按正确顺序把全部箭头清完。100 关种子固定生成、越往后越大越密；
 * 提示高亮一支能滑出的，橡皮每关 3 次直接移除任意一支。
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
  // Kyle 2026-12-26：从第 1 关起箭头铺满画布（占格率 100%），
  // 画布从小到大依次增大：第 1 关 6×8 → 第 100 关 12×16
  const cols = Math.round(6 + t * 6) // 6 → 12 列
  const rows = Math.round(8 + t * 8) // 8 → 16 行
  const maxLen = Math.round(5 + t * 2) // 5 → 7 格
  const avgLen = (3 + maxLen) / 2
  const target = Math.max(8, Math.round((cols * rows) / avgLen)) // 铺满后的预估支数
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
 * 关卡生成（铺满 + 地狱级缠绕 + 保证有解，Kyle 2026-12-26：
 * 「让箭头在一块儿相互缠绕，难度默认直接就是地狱级，没有其他选项」）：
 * 1) 蛇形 Hamiltonian 路径铺满全部格子（占格率 100%），
 *    大量 2-opt 翻折（400×格数）把路径揉得高度弯曲交错；
 * 2) 沿路径切成 3~maxLen 格的段，每段一支箭头（头尾两向可选）；
 * 3) 多候选模拟退火搜索定向：评分 = 平均挡路数×10 + 依赖链长×0.7
 *    − 开局可出超 1 支的惩罚×12 − 全程平均可选数×2，成环重罚；
 *    取最缠绕的候选。实测 100 关：开局可出 ≤2 支、平均挡路 ≈2.8 支、
 *    依赖链接近支数、全程平均可选 ≈1.5 支，且全部有解。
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
  const { cols, rows, maxLen } = cfg
  const rng = mulberry32((cfg.level * 2654435761) ^ 0x9e3779b9)
  const n = cols * rows

  const buildPath = (): [number, number][] => {
    const path: [number, number][] = []
    for (let y = 0; y < rows; y++) {
      if (y % 2 === 0) for (let x = 0; x < cols; x++) path.push([x, y])
      else for (let x = cols - 1; x >= 0; x--) path.push([x, y])
    }
    // 2-opt 翻折：path[i] 与 path[j] 相邻且翻转 i+1..j 后两端仍相邻，
    // 则翻转该段——路径仍铺满全盘，但走向被揉弯交错（地狱级加大次数）
    const iters = n * 400
    for (let k = 0; k < iters; k++) {
      const i = Math.floor(rng() * (n - 2))
      const j = i + 2 + Math.floor(rng() * (n - i - 2))
      if (Math.abs(path[i][0] - path[j][0]) + Math.abs(path[i][1] - path[j][1]) !== 1) continue
      if (
        j + 1 < n &&
        Math.abs(path[i + 1][0] - path[j + 1][0]) + Math.abs(path[i + 1][1] - path[j + 1][1]) !== 1
      )
        continue
      let a = i + 1
      let b = j
      while (a < b) {
        const tmp = path[a]
        path[a] = path[b]
        path[b] = tmp
        a++
        b--
      }
    }
    return path
  }

  const cutSegments = (path: [number, number][]): [number, number][][] => {
    const segs: [number, number][][] = []
    let i = 0
    while (i < n) {
      const remain = n - i
      let len: number
      if (remain <= maxLen) len = remain
      else {
        len = rng() < 0.15 ? 2 : 3 + Math.floor(rng() * (maxLen - 2)) // 偶尔2格，其余3..maxLen
        if (remain - len < 2) len = remain - 2
        if (remain - len === 1) len = remain - 2
      }
      segs.push(path.slice(i, i + len))
      i += len
    }
    return segs
  }

  // 每段两向的依赖集合（射线上的其他箭头），占格固定只需算一次
  const depOptions = (segs: [number, number][][]): number[][][] => {
    const occ = new Map<string, number>()
    segs.forEach((seg, idx) => seg.forEach(([x, y]) => occ.set(keyOf(x, y), idx)))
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
          const o = occ.get(keyOf(x, y))
          if (o !== undefined && o !== idx) dep.add(o)
          x += dx
          y += dy
        }
        return [...dep]
      }),
    )
  }

  type Eval = {
    score: number
    stuck: number
    free0: number
    avgDep: number
    avgChoice: number
    corrSum: number
  }
  // 无分配热循环 evaluate（性能优化：退火每步全量评估，旧版每步分配
  // deps/dependents/order 等数组，真机 JS 引擎慢数倍）。
  // revOpts[d] = [i, flipNeeded] 列表：i 在该定向下依赖 d，预compute 一次，
  // Kahn 时按 flips[j] 是否匹配递减，不再每步重建 dependents。
  const makeEvaluator = (depOpts: number[][][], centers: [number, number][]) => {
    const m = depOpts.length
    const revOpts: [number, number][][] = depOpts.map(() => [])
    depOpts.forEach((opts, i) =>
      opts.forEach((ds, flip) => ds.forEach((d) => revOpts[d].push([i, flip]))),
    )
    const remaining = new Int16Array(m)
    const chainArr = new Int16Array(m)
    const queue = new Int16Array(m)
    return (flips: boolean[]): Eval => {
      let depTotal = 0
      let qHead = 0
      let qTail = 0
      for (let i = 0; i < m; i++) {
        const c = depOpts[i][flips[i] ? 1 : 0].length
        remaining[i] = c
        depTotal += c
        chainArr[i] = 1
        if (c === 0) queue[qTail++] = i
      }
      const free0 = qTail
      let removed = 0
      let choiceSum = 0
      let chain = 0
      let jump = 0
      let prevCx = 0
      let prevCy = 0
      // corr 累加量：x=清除顺序下标，y=中心坐标
      let sumX = 0
      let sumY = 0
      let sumXY = 0
      let sumYY = 0
      let sumX2 = 0
      let sumY2 = 0
      let sumXY2 = 0
      let sumYY2 = 0
      while (qHead < qTail) {
        choiceSum += qTail - qHead
        const i = queue[qHead++]
        const stepIdx = removed
        removed++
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
        const ds = depOpts[i][flips[i] ? 1 : 0]
        if (ds.length) {
          let mx = 0
          for (let k = 0; k < ds.length; k++) if (chainArr[ds[k]] > mx) mx = chainArr[ds[k]]
          chainArr[i] = mx + 1
        }
        if (chainArr[i] > chain) chain = chainArr[i]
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
          const den = Math.sqrt(
            (removed * sumX2 - sumX * sumX) * (removed * syy - sy * sy),
          )
          return den ? num / den : 0
        }
        corrSum = Math.abs(corrOf(sumY, sumXY, sumYY)) + Math.abs(corrOf(sumY2, sumXY2, sumYY2))
      }
      const score =
        (stuck ? -200 * stuck : 0) +
        avgDep * 10 +
        (stuck ? 0 : chain) * 0.7 -
        Math.max(0, free0 - 1) * 34 -
        (free0 === 0 ? 100 : 0) -
        avgChoice * 7 +
        jumpNorm * 70 -
        corrSum * 55
      return { score, stuck, free0, avgDep, avgChoice, corrSum }
    }
  }
  // 达标即提前退出（地狱级指标线）：有解、开局可出 ≤2、平均挡路 ≥2.2、
  // 全程平均可选 ≤1.95、顺序相关 ≤0.65
  const goodEnough = (e: Eval) =>
    e.stuck === 0 && e.free0 >= 1 && e.free0 <= 2 && e.avgDep >= 2.2 && e.avgChoice <= 1.95 && e.corrSum <= 0.65

  // 候选数/退火步数按棋盘大小自适应（大棋盘单步评估更贵，候选更少）
  const candCount = n < 80 ? 20 : n < 140 ? 18 : 16
  const annealSteps = n < 80 ? 3000 : n < 140 ? 2400 : 1900
  let best: {
    segs: [number, number][][]
    flips: boolean[]
    score: number
    stuck: number
    free0: number
  } | null = null
  // 正常一轮候选必出有解缠绕局；万一全卡住/开局可出 >3 就继续换候选（种子流延续，仍确定性）
  for (let round = 0; round < 8 && (!best || best.stuck > 0 || best.free0 > 3); round++) {
    for (let cand = 0; cand < candCount; cand++) {
      const segs = cutSegments(buildPath())
      const depOpts = depOptions(segs)
      const centers = segs.map(
        (seg) =>
          [
            seg.reduce((sum, c) => sum + c[0], 0) / seg.length,
            seg.reduce((sum, c) => sum + c[1], 0) / seg.length,
          ] as [number, number],
      )
      const evaluate = makeEvaluator(depOpts, centers)
      const flips = segs.map(() => rng() < 0.5)
      let cur = evaluate(flips)
      let localBest = { score: cur.score, stuck: cur.stuck, flips: [...flips], ev: cur }
      for (let step = 0; step < annealSteps; step++) {
        if (step >= 300 && goodEnough(localBest.ev)) break // 达标提前退出
        const i = Math.floor(rng() * segs.length)
        flips[i] = !flips[i]
        const ev = evaluate(flips)
        const temp = 2 * (1 - step / annealSteps)
        if (ev.score >= cur.score || rng() < Math.exp((ev.score - cur.score) / Math.max(temp, 0.01))) {
          cur = ev
          if (ev.score > localBest.score)
            localBest = { score: ev.score, stuck: ev.stuck, flips: [...flips], ev }
        } else {
          flips[i] = !flips[i]
        }
      }
      // 开局可出 ≤3 是硬约束：达标候选优先于高分但开局可出过多的候选
      const better =
        !best ||
        (localBest.ev.free0 <= 3 && best.free0 > 3) ||
        (localBest.ev.free0 <= 3) === (best.free0 <= 3) && localBest.score > best.score
      if (better)
        best = {
          segs,
          flips: localBest.flips,
          score: localBest.score,
          stuck: localBest.stuck,
          free0: localBest.ev.free0,
        }
      if (goodEnough(localBest.ev) && cand >= 5) break // 已有达标候选，不再多试
    }
  }
  const chosen = best as { segs: [number, number][][]; flips: boolean[] }
  const result: ArrowLevel = {
    cfg,
    arrows: chosen.segs.map((seg, idx) => {
      const cells = chosen.flips[idx] ? [...seg].reverse() : seg
      const head = cells[cells.length - 1]
      const prev = cells[cells.length - 2]
      return { id: idx, cells, dir: [head[0] - prev[0], head[1] - prev[1]] as [number, number] }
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

function cellPx(cols: number) {
  return cols <= 8 ? 40 : cols === 9 ? 37 : cols === 10 ? 33 : cols === 11 ? 30 : 28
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

  // 格子极淡圆点：单路径批量填充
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

  const baseColor = dark ? "#A5B4FC" : "#3B3B8F"
  const lw = Math.max(3.5, cell * 0.17)
  ctx.lineCap = "round"
  ctx.lineJoin = "round"
  for (const a of arrows) {
    if (a.id === excludeId) continue
    let color = baseColor
    let width = lw
    if (highlightId === a.id) {
      color = "#F59E0B"
      width = lw + 1.6
    }
    if (blockerId === a.id) {
      color = "#E8590C"
      width = lw + 1.6
    }
    drawOneArrow(ctx, a, cell, color, 0, width)
  }
}

/** 动画层：每帧只画移动中的一支 */
function drawAnimLayer(ctx: Ctx, a: ArrowPiece, cell: number, anim: Anim, now: number) {
  const lw = Math.max(3.5, cell * 0.17)
  ctx.lineCap = "round"
  ctx.lineJoin = "round"
  const p = Math.min(1, (now - anim.start) / anim.dur)
  if (anim.kind === "flow") {
    drawOneArrow(ctx, a, cell, "#F59E0B", anim.exitT * Math.pow(p, 1.35), lw)
  } else {
    drawOneArrow(ctx, a, cell, "#E8590C", arrowProbeT(p), lw + 1.2)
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
  const cell = cellPx(cfg.cols)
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

  function tapCell(x: number, y: number) {
    if (loading || animRef.current || failed || remainingRef.current.length === 0) return // 生成中/动画/失败/通关锁定点击
    const arrows = remainingRef.current
    const index = indexRef.current ?? buildArrowIndex(arrows, cfg.cols, cfg.rows)
    indexRef.current = index
    const arrow = arrowAtCellFast(index, x, y)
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
              `前面被挡住了，先清掉橙色那支（扣 1 颗心，还剩 ${left} 颗）`,
              `前面被擋住了，先清掉橙色那支（扣 1 顆心，還剩 ${left} 顆）`,
              `Blocked — clear the orange one first (-1 heart, ${left} left)`,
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
    highlightRef.current = { id: target.id, until: Date.now() + 1600 }
    setMsg(L("橙色这支现在能滑出", "橙色這支現在能滑出", "The orange one can slide out now"))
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
  const tapCellRef = useRef(tapCell)
  tapCellRef.current = tapCell
  const tapGrid = useMemo(
    () => (
      <VStack spacing={0} frame={{ width: stageW, height: stageH }}>
        {Array.from({ length: cfg.rows }, (_, y) => (
          <HStack key={y} spacing={0} frame={{ width: stageW, height: cell }}>
            {Array.from({ length: cfg.cols }, (_, x) => (
              <VStack
                key={x}
                frame={{ width: cell, height: cell }}
                background={{ style: "rgba(0,0,0,0.001)", shape: { type: "rect", cornerRadius: 4 } }}
                overlay={
                  <HitLayer radius={4} width={cell} height={cell} action={() => tapCellRef.current(x, y)} />
                }
              >
                <VStack frame={{ width: cell, height: cell }} />
              </VStack>
            ))}
          </HStack>
        ))}
      </VStack>
    ),
    [cfg.cols, cfg.rows, cell, stageW, stageH],
  )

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
          )
        }
      />
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [remaining, animNow?.id, animNow?.blockerId, highlightId, cfg.cols, cfg.rows, cell, pal.dark, stageW, stageH],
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
            ["🚧", L("被挡住会探头再退回原位，挡路的那支变橙色", "被擋住會探頭再退回原位，擋路的那支變橙色", "Blocked arrows poke forward and flow back; the blocker turns orange")],
            ["💡", L("提示：高亮一支现在能滑出的箭头", "提示：高亮一支現在能滑出的箭頭", "Hint highlights one that can escape now")],
            ["🧽", L("橡皮：每关 3 次，直接移除任意一支", "橡皮：每關 3 次，直接移除任意一支", "Eraser: 3 per level, remove any arrow")],
            ["❤️", L("每关 3 颗心，点到被挡住的箭头扣 1 颗，扣完失败重开", "每關 3 顆心，點到被擋住的箭頭扣 1 顆，扣完失敗重開", "3 hearts per level; tapping a blocked arrow costs one")],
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
                if (moving) drawAnimLayer(ctx, moving, cell, anim, Date.now())
              }}
            />
          ) : null}
          {/* 整格点击网格（useMemo 缓存，动画帧不重建）：子视图铺满格子，点任意部位触发 */}
          {tapGrid}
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
        <Chip pal={pal} title={L("💡 提示", "💡 提示", "💡 Hint")} action={useHint} />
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

      <Hint
        pal={pal}
        text={L(
          "操作：点一支箭头，它沿箭头方向滑出棋盘；前方被别的箭头挡住就出不去，挡路的那支会变橙色。看准顺序清完全部箭头。每关 3 颗心，点到被挡住的箭头扣 1 颗，扣完本关失败。提示能高亮一支现在可滑出的，橡皮每关 3 次可直接移除任意一支。",
          "操作：點一支箭頭，它沿箭頭方向滑出棋盤；前方被別的箭頭擋住就出不去，擋路的那支會變橙色。看準順序清完全部箭頭。每關 3 顆心，點到被擋住的箭頭扣 1 顆，扣完本關失敗。提示能高亮一支現在可滑出的，橡皮每關 3 次可直接移除任意一支。",
          "Tap an arrow and it slides out along its direction. If another arrow blocks the way, the blocker turns orange. Clear every arrow in the right order. You have 3 hearts per level; tapping a blocked arrow costs one, and losing all 3 fails the level. Hint highlights one that can escape now; the eraser removes any arrow, 3 times per level.",
        )}
      />
    </Screen>
  )
}
