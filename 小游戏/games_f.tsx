/**
 * games_f.tsx — 小游戏玩法组 F
 * 接水管（旋转管道连通水源与出口）/ 雪上兄弟（原创雪球平台玩法，只借机制，美术全部几何原创）
 * 全部文案三语（简体 / 繁體 / English），无网络、无外部素材。
 * 可点元素一律死宽高 + HitLayer 整面点击；定时器卸载清理。
 */

import { Canvas, GeometryReader, HStack, Spacer, Text, VStack, ZStack, useEffect, useRef, useState } from "scripting"
import { makeL, ToolProps, useSavedState } from "./theme"
import { Chip, GlassCard, Hint, HitLayer, PrimaryButton, ResultBanner, Screen } from "./ui"

type Props = ToolProps & { onBack: () => void }
type Ctx = any

// ============================================================
// 接水管：纯逻辑（可测）
// 方向：0=北 1=东 2=南 3=西；管道 rot=0 时的开口：
// 直管 [北,南]、弯管 [北,东]、T 型 [北,东,南]，旋转即开口整体转 rot*90°
// ============================================================
// === PIPES LOGIC START ===
export type PipeType = "straight" | "bend" | "tee"
export type PipeCell = { type: PipeType; rot: number }
export type PipesLevel = {
  size: number
  cells: PipeCell[]
  sourceRow: number
  exitRow: number
}

const PIPE_BASE: Record<PipeType, number[]> = {
  straight: [0, 2],
  bend: [0, 1],
  tee: [0, 1, 2],
}
const DIR_DX = [0, 1, 0, -1]
const DIR_DY = [-1, 0, 1, 0]

/** 某格管道当前开口方向列表 */
export function pipeOpenings(cell: PipeCell): number[] {
  return PIPE_BASE[cell.type].map((d) => (d + cell.rot) % 4)
}

function pipeFromOpenings(openings: number[]): PipeCell {
  const want = [...openings].sort((a, b) => a - b).join(",")
  const types: PipeType[] = ["straight", "bend", "tee"]
  for (const type of types) {
    for (let rot = 0; rot < 4; rot++) {
      const got = PIPE_BASE[type].map((d) => (d + rot) % 4).sort((a, b) => a - b).join(",")
      if (got === want) return { type, rot }
    }
  }
  return { type: "straight", rot: 0 }
}

/**
 * 连通判定：水从左侧水源（sourceRow 行西侧）进入，
 * 沿开口互相对上的管道扩散；出口格被点亮且有东开口即通关。
 * 返回每格是否通水（lit）与是否通关（solved）。
 */
export function pipesFlow(
  size: number,
  cells: PipeCell[],
  sourceRow: number,
  exitRow: number
): { lit: boolean[]; solved: boolean } {
  const lit = new Array<boolean>(size * size).fill(false)
  const start = sourceRow * size
  if (!pipeOpenings(cells[start]).includes(3)) return { lit, solved: false }
  const queue = [start]
  lit[start] = true
  while (queue.length > 0) {
    const idx = queue.shift() as number
    const x = idx % size
    const y = Math.floor(idx / size)
    for (const d of pipeOpenings(cells[idx])) {
      const nx = x + DIR_DX[d]
      const ny = y + DIR_DY[d]
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue
      const nIdx = ny * size + nx
      if (lit[nIdx]) continue
      if (!pipeOpenings(cells[nIdx]).includes((d + 2) % 4)) continue
      lit[nIdx] = true
      queue.push(nIdx)
    }
  }
  const exitIdx = exitRow * size + (size - 1)
  const solved = lit[exitIdx] && pipeOpenings(cells[exitIdx]).includes(1)
  return { lit, solved }
}

/**
 * 关卡生成（保证有解）：先随机 DFS 找一条左列水源行 → 右列出口行的通路，
 * 通路格按进出方向定管道（部分升级为 T 型多一个开口，仍有解），
 * 其余格填随机管道，最后把所有格旋转打乱且保证开局未通关。
 */
export function generatePipesLevel(size: number, rand: () => number = Math.random): PipesLevel {
  const sourceRow = Math.floor(rand() * size)
  const exitRow = Math.floor(rand() * size)
  const start = sourceRow * size
  const goal = exitRow * size + (size - 1)

  // 随机 DFS 找通路（东向优先，通路不会太绕）
  const visited = new Array<boolean>(size * size).fill(false)
  const path: number[] = []
  const dfs = (idx: number): boolean => {
    visited[idx] = true
    path.push(idx)
    if (idx === goal) return true
    const x = idx % size
    const y = Math.floor(idx / size)
    const dirs = [1, 0, 2, 3].sort(() => rand() - 0.5)
    dirs.sort((a, b) => (a === 1 && rand() < 0.65 ? -1 : b === 1 && rand() < 0.65 ? 1 : 0))
    for (const d of dirs) {
      const nx = x + DIR_DX[d]
      const ny = y + DIR_DY[d]
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue
      const nIdx = ny * size + nx
      if (visited[nIdx]) continue
      if (dfs(nIdx)) return true
    }
    path.pop()
    return false
  }
  dfs(start)

  const dirBetween = (from: number, to: number): number => {
    const dx = (to % size) - (from % size)
    const dy = Math.floor(to / size) - Math.floor(from / size)
    if (dx === 1) return 1
    if (dx === -1) return 3
    if (dy === 1) return 2
    return 0
  }

  const cells: PipeCell[] = new Array(size * size)
  const onPath = new Set(path)
  path.forEach((idx, i) => {
    const openings: number[] = []
    if (i === 0) openings.push(3)
    else openings.push(dirBetween(idx, path[i - 1]))
    if (i === path.length - 1) openings.push(1)
    else openings.push(dirBetween(idx, path[i + 1]))
    // 约 1/4 通路格升级 T 型：多开一个口，解法不变但干扰更强
    if (rand() < 0.25) {
      const extra = [0, 1, 2, 3].filter((d) => !openings.includes(d))
      if (extra.length > 0) openings.push(extra[Math.floor(rand() * extra.length)])
    }
    cells[idx] = pipeFromOpenings(openings)
  })
  for (let i = 0; i < size * size; i++) {
    if (onPath.has(i)) continue
    const r = rand()
    const type: PipeType = r < 0.4 ? "straight" : r < 0.8 ? "bend" : "tee"
    cells[i] = { type, rot: Math.floor(rand() * 4) }
  }

  // 打乱旋转，保证开局未通关
  for (let attempt = 0; attempt < 40; attempt++) {
    for (let i = 0; i < cells.length; i++) {
      cells[i] = { type: cells[i].type, rot: Math.floor(rand() * 4) }
    }
    if (!pipesFlow(size, cells, sourceRow, exitRow).solved) break
    if (attempt === 39) {
      // 兜底：转水源格直到断开（直管/弯管/T 型必有断开的旋转）
      for (let rot = 0; rot < 4; rot++) {
        cells[start] = { type: cells[start].type, rot }
        if (!pipesFlow(size, cells, sourceRow, exitRow).solved) break
      }
    }
  }
  return { size, cells, sourceRow, exitRow }
}
// === PIPES LOGIC END ===

// ============================================================
// 接水管：界面
// ============================================================

const PIPES_DIFFS = [
  { size: 5, zh: "初级 5×5", tw: "初級 5×5", en: "Easy 5×5" },
  { size: 6, zh: "中级 6×6", tw: "中級 6×6", en: "Normal 6×6" },
  { size: 7, zh: "高级 7×7", tw: "高級 7×7", en: "Hard 7×7" },
]

function drawPipeCell(
  ctx: Ctx,
  cell: PipeCell,
  lit: boolean,
  size: number,
  pal: Props["pal"],
  isSource: boolean,
  isExit: boolean
) {
  const c = size / 2
  const edge = (d: number): [number, number] =>
    d === 0 ? [c, 0] : d === 1 ? [size, c] : d === 2 ? [c, size] : [0, c]
  const body = lit ? "#1B9BD8" : pal.dark ? "rgba(255,255,255,0.34)" : "rgba(23,20,31,0.30)"
  const core = lit ? "#AEE9FF" : pal.dark ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.75)"
  // 管身
  ctx.lineCap = "round"
  for (const d of pipeOpenings(cell)) {
    const [ex, ey] = edge(d)
    ctx.beginPath()
    ctx.moveTo(c, c)
    ctx.lineTo(ex, ey)
    ctx.strokeStyle = body
    ctx.lineWidth = size * 0.36
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.arc(c, c, size * 0.18, 0, Math.PI * 2)
  ctx.fillStyle = body
  ctx.fill()
  // 管芯高光（通水时更亮）
  for (const d of pipeOpenings(cell)) {
    const [ex, ey] = edge(d)
    ctx.beginPath()
    ctx.moveTo(c, c)
    ctx.lineTo(ex, ey)
    ctx.strokeStyle = core
    ctx.lineWidth = size * 0.15
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.arc(c, c, size * 0.09, 0, Math.PI * 2)
  ctx.fillStyle = core
  ctx.fill()
  // 水源标记：西侧蓝点；出口标记：东侧橙环
  if (isSource) {
    ctx.beginPath()
    ctx.arc(5, c, 5, 0, Math.PI * 2)
    ctx.fillStyle = "#1B9BD8"
    ctx.fill()
    ctx.beginPath()
    ctx.arc(5, c, 2.2, 0, Math.PI * 2)
    ctx.fillStyle = "#FFFFFF"
    ctx.fill()
  }
  if (isExit) {
    ctx.beginPath()
    ctx.arc(size - 5, c, 5, 0, Math.PI * 2)
    ctx.strokeStyle = lit ? "#2FBF71" : "#F07B3F"
    ctx.lineWidth = 3
    ctx.stroke()
  }
}

export function PipesGame({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [diff, setDiff] = useState(0)
  const [level, setLevel] = useState(1)
  const [board, setBoard] = useState<PipesLevel>(() => generatePipesLevel(PIPES_DIFFS[0].size))
  const [steps, setSteps] = useState(0)
  const [best, setBest] = useSavedState("best.pipes", 0)
  const initialRef = useRef<PipeCell[]>(board.cells)
  const boardRef = useRef<PipesLevel>(board) // 连点时以 ref 为准，避免闭包旧棋盘丢旋转

  const flow = pipesFlow(board.size, board.cells, board.sourceRow, board.exitRow)
  const won = flow.solved
  const cell = Math.floor((312 - (board.size - 1) * 4) / board.size)

  function startLevel(nextDiff: number, nextLevel: number) {
    const b = generatePipesLevel(PIPES_DIFFS[nextDiff].size)
    initialRef.current = b.cells
    boardRef.current = b
    setBoard(b)
    setSteps(0)
    setLevel(nextLevel)
  }

  function rotate(idx: number) {
    const cur = boardRef.current
    if (pipesFlow(cur.size, cur.cells, cur.sourceRow, cur.exitRow).solved) return
    const cells = cur.cells.map((c, i) => (i === idx ? { type: c.type, rot: (c.rot + 1) % 4 } : c))
    boardRef.current = { ...cur, cells }
    setBoard(boardRef.current)
    setSteps((s) => s + 1)
    const f = pipesFlow(cur.size, cells, cur.sourceRow, cur.exitRow)
    if (f.solved) {
      feedback("win")
      if (level > best) setBest(level)
    } else {
      feedback("tap")
    }
  }

  const stat = (label: string, value: string) => (
    <VStack spacing={2} frame={{ width: 96 }}>
      <Text font={12} foregroundStyle={pal.sub} lineLimit={1} frame={{ width: 96 }} multilineTextAlignment="center">
        {label}
      </Text>
      <Text font={20} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1} frame={{ width: 96 }} multilineTextAlignment="center">
        {value}
      </Text>
    </VStack>
  )

  return (
    <Screen pal={pal} title={L("接水管", "接水管", "Pipes")} onBack={onBack}>
      <GlassCard pal={pal} padding={12}>
        <HStack spacing={6} frame={{ maxWidth: "infinity" }}>
          <Spacer />
          {PIPES_DIFFS.map((d, i) => (
            <Chip
              key={d.size}
              pal={pal}
              title={L(d.zh, d.tw, d.en)}
              selected={diff === i}
              action={() => {
                if (diff === i) return
                setDiff(i)
                startLevel(i, 1)
                feedback("tap")
              }}
            />
          ))}
          <Spacer />
        </HStack>
        <HStack spacing={8} frame={{ maxWidth: "infinity" }}>
          <Spacer />
          {stat(L("关卡", "關卡", "Level"), String(level))}
          {stat(L("步数", "步數", "Moves"), String(steps))}
          {stat(L("纪录", "紀錄", "Best"), best > 0 ? L(`第 ${best} 关`, `第 ${best} 關`, `Lv ${best}`) : "—")}
          <Spacer />
        </HStack>
      </GlassCard>

      <GlassCard pal={pal} padding={12}>
        <VStack spacing={4} frame={{ maxWidth: "infinity" }}>
          {Array.from({ length: board.size }, (_, y) => (
            <HStack key={y} spacing={4}>
              {Array.from({ length: board.size }, (_, x) => {
                const idx = y * board.size + x
                const c = board.cells[idx]
                // Canvas 子内容铺满 cell×cell，overlay 点击层随之整格可点（overlay 只撑子内容大小）
                return (
                  <ZStack
                    key={x}
                    frame={{ width: cell, height: cell }}
                    background={{
                      style: flow.lit[idx]
                        ? pal.dark
                          ? "rgba(27,155,216,0.20)"
                          : "rgba(27,155,216,0.14)"
                        : pal.chip,
                      shape: { type: "rect", cornerRadius: 9 },
                    }}
                    overlay={<HitLayer action={() => rotate(idx)} radius={9} />}
                  >
                    <Canvas
                      frame={{ width: cell, height: cell }}
                      opaque={false}
                      draw={(ctx: Ctx) =>
                        drawPipeCell(
                          ctx,
                          c,
                          flow.lit[idx],
                          cell,
                          pal,
                          x === 0 && y === board.sourceRow,
                          x === board.size - 1 && y === board.exitRow
                        )
                      }
                    />
                  </ZStack>
                )
              })}
            </HStack>
          ))}
        </VStack>
        <Hint
          pal={pal}
          text={L(
            "点管道旋转 90°，把左侧蓝点水源的水接到右侧橙环出口，通水的管道会变蓝。",
            "點管道旋轉 90°，把左側藍點水源的水接到右側橙環出口，通水的管道會變藍。",
            "Tap a pipe to rotate it. Connect the blue source on the left to the orange outlet on the right."
          )}
        />
      </GlassCard>

      {won ? (
        <ResultBanner
          pal={pal}
          text={L("🎉 接通了！", "🎉 接通了！", "🎉 Connected!")}
          sub={L(
            `第 ${level} 关 · ${steps} 步`,
            `第 ${level} 關 · ${steps} 步`,
            `Level ${level} · ${steps} moves`
          )}
        />
      ) : null}

      {won ? (
        <PrimaryButton
          pal={pal}
          title={L("下一关", "下一關", "Next level")}
          action={() => {
            startLevel(diff, level + 1)
            feedback("pop")
          }}
        />
      ) : null}

      <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
        <Spacer />
        <Chip
          pal={pal}
          title={L("重开本关", "重開本關", "Restart")}
          action={() => {
            boardRef.current = { ...boardRef.current, cells: initialRef.current }
            setBoard(boardRef.current)
            setSteps(0)
            feedback("tap")
          }}
        />
        <Chip
          pal={pal}
          title={L("换一关", "換一關", "New puzzle")}
          action={() => {
            startLevel(diff, level)
            feedback("tap")
          }}
        />
        <Spacer />
      </HStack>
    </Screen>
  )
}

// ============================================================
// 雪上兄弟：纯逻辑（可测）
// 原创雪球平台玩法：射雪球逐级冻住敌人 → 推全冻的敌人成雪球滚动撞飞清版。
// 舞台固定 354×360，坐标为左上角，单位 pt；一帧约 50ms。
// ============================================================
// === SNOW LOGIC START ===
export const SNOW_W = 354
export const SNOW_H = 360
export const SNOW_PLAYER_W = 26
export const SNOW_PLAYER_H = 34
export const SNOW_ENEMY_W = 26
export const SNOW_ENEMY_H = 26
export const SNOW_BALL_R = 16

export type SnowPlatform = { x: number; y: number; w: number }
export type SnowEnemy = {
  x: number
  y: number
  vx: number
  vy: number
  freeze: number // 0..3，3=全冻
  state: "patrol" | "frozen" | "rolling" | "gone"
  plat: number // 巡逻平台下标
  thaw: number // 解冻倒计时（帧）
  rollTime: number
}
export type SnowShot = { x: number; y: number; vx: number }
export type SnowState = {
  level: number
  score: number
  lives: number
  frame: number
  phase: "playing" | "clear" | "over"
  platforms: SnowPlatform[]
  player: { x: number; y: number; vy: number; face: number; grounded: boolean; invuln: number; cooldown: number }
  enemies: SnowEnemy[]
  shots: SnowShot[]
}
/** move=按住连续移动方向；step=点按走一步方向（可选，向后兼容旧调用） */
export type SnowInput = { move: number; jump: boolean; shoot: boolean; step?: number }
export type SnowEvent = "shoot" | "freeze" | "frozen" | "push" | "kill" | "hurt" | "clear" | "over"

const SNOW_GRAVITY = 0.9
const SNOW_JUMP_V = -13.5
export const SNOW_PLAYER_SPEED = 3.0 // pt/帧（50ms 帧 ≈ 60pt/s，Kyle 真机反馈放慢）
export const SNOW_STEP_DIST = 12 // 点按一下走一步的距离 pt
const SNOW_SHOT_SPEED = 7
const SNOW_ROLL_SPEED = 6.5

/** 三关原创平台布局（地面为最后一块，y=336 通宽） */
export const SNOW_LEVELS: { platforms: SnowPlatform[]; spawns: { plat: number; x: number }[] }[] = [
  {
    platforms: [
      { x: 30, y: 262, w: 120 },
      { x: 204, y: 262, w: 120 },
      { x: 110, y: 188, w: 134 },
      { x: 30, y: 114, w: 100 },
      { x: 224, y: 114, w: 100 },
      { x: 0, y: 336, w: SNOW_W },
    ],
    spawns: [
      { plat: 0, x: 70 },
      { plat: 1, x: 250 },
      { plat: 2, x: 160 },
    ],
  },
  {
    platforms: [
      { x: 0, y: 270, w: 110 },
      { x: 140, y: 238, w: 90 },
      { x: 244, y: 270, w: 110 },
      { x: 60, y: 166, w: 100 },
      { x: 200, y: 166, w: 100 },
      { x: 132, y: 94, w: 90 },
      { x: 0, y: 336, w: SNOW_W },
    ],
    spawns: [
      { plat: 0, x: 40 },
      { plat: 2, x: 290 },
      { plat: 3, x: 90 },
      { plat: 4, x: 240 },
    ],
  },
  {
    platforms: [
      { x: 20, y: 278, w: 90 },
      { x: 150, y: 246, w: 70 },
      { x: 250, y: 278, w: 90 },
      { x: 40, y: 174, w: 80 },
      { x: 160, y: 142, w: 70 },
      { x: 250, y: 174, w: 84 },
      { x: 120, y: 70, w: 114 },
      { x: 0, y: 336, w: SNOW_W },
    ],
    spawns: [
      { plat: 0, x: 45 },
      { plat: 2, x: 285 },
      { plat: 3, x: 65 },
      { plat: 5, x: 285 },
      { plat: 6, x: 165 },
    ],
  },
]

export function makeSnowState(level: number, score = 0, lives = 3): SnowState {
  const cycle = Math.floor((level - 1) / SNOW_LEVELS.length)
  const def = SNOW_LEVELS[(level - 1) % SNOW_LEVELS.length]
  const speedScale = 1 + cycle * 0.15
  const spawns = [...def.spawns]
  // 三关之后循环布局，逐轮多加一只敌人、速度略升
  for (let i = 0; i < cycle && i < def.platforms.length - 1; i++) {
    const p = def.platforms[i]
    spawns.push({ plat: i, x: p.x + Math.max(4, Math.min(p.w - SNOW_ENEMY_W - 4, p.w * (i % 2 ? 0.22 : 0.68))) })
  }
  return {
    level,
    score,
    lives,
    frame: 0,
    phase: "playing",
    platforms: def.platforms.map((p) => ({ ...p })),
    player: { x: 24, y: 336 - SNOW_PLAYER_H, vy: 0, face: 1, grounded: true, invuln: 0, cooldown: 0 },
    enemies: spawns.map((s, i) => ({
      x: s.x,
      y: def.platforms[s.plat].y - SNOW_ENEMY_H,
      vx: (i % 2 === 0 ? 1 : -1) * (1.1 + (i % 3) * 0.25) * speedScale,
      vy: 0,
      freeze: 0,
      state: "patrol" as const,
      plat: s.plat,
      thaw: 0,
      rollTime: 0,
    })),
    shots: [],
  }
}

export function snowOverlaps(
  ax: number, ay: number, aw: number, ah: number,
  bx: number, by: number, bw: number, bh: number
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by
}

/** 单向平台落点：下落中脚底穿过平台顶面且水平重叠时，返回平台顶 y，否则 null */
export function snowLanding(
  platforms: SnowPlatform[],
  x: number,
  w: number,
  prevBottom: number,
  nextBottom: number
): number | null {
  let best: number | null = null
  for (const p of platforms) {
    if (x + w <= p.x || x >= p.x + p.w) continue
    if (prevBottom <= p.y + 1 && nextBottom >= p.y) {
      if (best === null || p.y < best) best = p.y
    }
  }
  return best
}

/**
 * 推进一帧（原地修改 state，与碰撞球的 ref 驱动写法一致），返回本帧事件供音效/存档。
 */
export function stepSnowGame(s: SnowState, input: SnowInput): SnowEvent[] {
  const events: SnowEvent[] = []
  if (s.phase !== "playing") return events
  s.frame++
  const pl = s.player
  if (pl.invuln > 0) pl.invuln--
  if (pl.cooldown > 0) pl.cooldown--

  // ---- 玩家移动 / 跳跃 / 重力 ----
  // 点按一步优先于连续移动：同帧两者都有时只走一步，避免叠加窜出
  if (input.step) {
    pl.face = Math.sign(input.step)
    pl.x += Math.sign(input.step) * SNOW_STEP_DIST
  } else if (input.move !== 0) {
    pl.face = input.move
    pl.x += input.move * SNOW_PLAYER_SPEED
  }
  pl.x = Math.max(0, Math.min(SNOW_W - SNOW_PLAYER_W, pl.x))
  if (input.jump && pl.grounded) {
    pl.vy = SNOW_JUMP_V
    pl.grounded = false
  }
  const prevBottom = pl.y + SNOW_PLAYER_H
  pl.vy += SNOW_GRAVITY
  pl.y += pl.vy
  pl.grounded = false
  if (pl.vy >= 0) {
    const landY = snowLanding(s.platforms, pl.x, SNOW_PLAYER_W, prevBottom, pl.y + SNOW_PLAYER_H)
    if (landY !== null) {
      pl.y = landY - SNOW_PLAYER_H
      pl.vy = 0
      pl.grounded = true
    }
  }
  if (pl.y > SNOW_H - SNOW_PLAYER_H) {
    pl.y = SNOW_H - SNOW_PLAYER_H
    pl.vy = 0
    pl.grounded = true
  }

  // ---- 射雪球 ----
  if (input.shoot && pl.cooldown <= 0 && s.shots.length < 3) {
    s.shots.push({
      x: pl.x + SNOW_PLAYER_W / 2 + pl.face * 16,
      y: pl.y + 12,
      vx: pl.face * SNOW_SHOT_SPEED,
    })
    pl.cooldown = 10
    events.push("shoot")
  }
  s.shots = s.shots.filter((sh) => {
    sh.x += sh.vx
    return sh.x > -8 && sh.x < SNOW_W + 8
  })

  // ---- 敌人巡逻 / 解冻 ----
  for (const e of s.enemies) {
    if (e.state === "patrol") {
      const speedFactor = 1 - e.freeze * 0.25
      e.x += Math.sign(e.vx) * Math.abs(e.vx) * speedFactor
      const p = s.platforms[e.plat]
      if (e.x < p.x) {
        e.x = p.x
        e.vx = Math.abs(e.vx)
      } else if (e.x > p.x + p.w - SNOW_ENEMY_W) {
        e.x = p.x + p.w - SNOW_ENEMY_W
        e.vx = -Math.abs(e.vx)
      }
      e.y = p.y - SNOW_ENEMY_H
      if (e.freeze > 0) {
        e.thaw--
        if (e.thaw <= 0) {
          e.freeze--
          e.thaw = 140
        }
      }
    } else if (e.state === "frozen") {
      e.thaw--
      if (e.thaw <= 0) {
        // 久不推会化开一层，回到巡逻
        e.freeze = 2
        e.state = "patrol"
        e.thaw = 140
        const p = s.platforms[e.plat]
        e.y = p.y - SNOW_ENEMY_H
        e.x = Math.max(p.x, Math.min(p.x + p.w - SNOW_ENEMY_W, e.x))
      }
    } else if (e.state === "rolling") {
      e.rollTime++
      const prevB = e.y + SNOW_BALL_R * 2
      e.vy += SNOW_GRAVITY
      e.x += e.vx
      e.y += e.vy
      if (e.vy >= 0) {
        const landY = snowLanding(s.platforms, e.x, SNOW_BALL_R * 2, prevB, e.y + SNOW_BALL_R * 2)
        if (landY !== null) {
          e.y = landY - SNOW_BALL_R * 2
          e.vy = 0
        }
      }
      if (e.y > SNOW_H - SNOW_BALL_R * 2) {
        e.y = SNOW_H - SNOW_BALL_R * 2
        e.vy = 0
      }
      // 撞墙或滚太久：雪球碎掉，里面的敌人也算清除
      if (e.x <= 0 || e.x >= SNOW_W - SNOW_BALL_R * 2 || e.rollTime > 360) {
        e.state = "gone"
        s.score += 200
        events.push("kill")
      }
    }
  }

  // ---- 雪球命中敌人：逐级冻住 ----
  for (const sh of [...s.shots]) {
    for (const e of s.enemies) {
      if (e.state !== "patrol") continue
      if (!snowOverlaps(sh.x - 5, sh.y - 5, 10, 10, e.x, e.y, SNOW_ENEMY_W, SNOW_ENEMY_H)) continue
      s.shots = s.shots.filter((x) => x !== sh)
      e.freeze = Math.min(3, e.freeze + 1)
      e.thaw = e.freeze >= 3 ? 420 : 200
      s.score += 50
      if (e.freeze >= 3) {
        e.state = "frozen"
        e.y = s.platforms[e.plat].y - SNOW_BALL_R * 2
        e.x = Math.max(0, Math.min(SNOW_W - SNOW_BALL_R * 2, e.x - 3))
        s.score += 100
        events.push("frozen")
      } else {
        events.push("freeze")
      }
      break
    }
  }

  // ---- 推全冻敌人 → 雪球滚动；滚动撞飞其他敌人 ----
  for (const e of s.enemies) {
    if (e.state === "frozen") {
      if (snowOverlaps(pl.x, pl.y, SNOW_PLAYER_W, SNOW_PLAYER_H, e.x, e.y, SNOW_BALL_R * 2, SNOW_BALL_R * 2)) {
        e.state = "rolling"
        e.vx = pl.face * SNOW_ROLL_SPEED
        e.vy = 0
        e.rollTime = 0
        e.x += pl.face * 6
        events.push("push")
      }
    } else if (e.state === "rolling") {
      for (const other of s.enemies) {
        if (other === e || other.state === "gone" || other.state === "rolling") continue
        const ow = other.state === "frozen" ? SNOW_BALL_R * 2 : SNOW_ENEMY_W
        const oh = other.state === "frozen" ? SNOW_BALL_R * 2 : SNOW_ENEMY_H
        if (snowOverlaps(e.x, e.y, SNOW_BALL_R * 2, SNOW_BALL_R * 2, other.x, other.y, ow, oh)) {
          other.state = "gone"
          s.score += 300
          events.push("kill")
        }
      }
    }
  }

  // ---- 敌人碰到玩家：扣命 + 短暂无敌 + 回出生点 ----
  if (pl.invuln <= 0) {
    for (const e of s.enemies) {
      if (e.state !== "patrol") continue
      if (snowOverlaps(pl.x + 3, pl.y + 3, SNOW_PLAYER_W - 6, SNOW_PLAYER_H - 6, e.x, e.y, SNOW_ENEMY_W, SNOW_ENEMY_H)) {
        s.lives--
        events.push("hurt")
        if (s.lives <= 0) {
          s.phase = "over"
          events.push("over")
        } else {
          pl.x = 24
          pl.y = 336 - SNOW_PLAYER_H
          pl.vy = 0
          pl.invuln = 70
        }
        break
      }
    }
  }

  // ---- 清版 ----
  if (s.phase === "playing" && s.enemies.every((e) => e.state === "gone")) {
    s.score += 500
    s.phase = "clear"
    events.push("clear")
  }
  return events
}
// === SNOW LOGIC END ===

// ============================================================
// 雪上兄弟：Canvas 原创绘制（几何雪人 / 独眼小怪 / 冰台）
// ============================================================

function snowCircle(ctx: Ctx, x: number, y: number, r: number, fill?: string, stroke?: string, lw = 2) {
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

function snowRRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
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

function drawSnowStage(ctx: Ctx, s: SnowState, pal: Props["pal"]) {
  const dark = pal.dark
  // 天空
  const g = ctx.createLinearGradient(0, 0, 0, SNOW_H)
  g.addColorStop(0, dark ? "#101A33" : "#A8DCFF")
  g.addColorStop(1, dark ? "#23365E" : "#EAF7FF")
  snowRRect(ctx, 0, 0, SNOW_W, SNOW_H, 20, g)
  // 月亮 / 太阳
  snowCircle(ctx, SNOW_W - 46, 44, 17, dark ? "#F5EFD0" : "#FFD166")
  if (dark) snowCircle(ctx, SNOW_W - 54, 38, 14, "#101A33")
  // 远山
  ctx.beginPath()
  ctx.ellipse(60, SNOW_H + 30, 150, 90, 0, 0, Math.PI * 2)
  ctx.fillStyle = dark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.55)"
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(310, SNOW_H + 40, 160, 100, 0, 0, Math.PI * 2)
  ctx.fillStyle = dark ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.45)"
  ctx.fill()
  // 飘雪（位置由帧数推导，确定性伪随机）
  for (let i = 0; i < 36; i++) {
    const fx = (i * 53 + s.frame * (1 + (i % 3))) % SNOW_W
    const fy = (i * 37 + s.frame * 2) % SNOW_H
    snowCircle(ctx, fx, fy, 1.6, dark ? "rgba(255,255,255,0.65)" : "rgba(255,255,255,0.9)")
  }
  // 冰台：冰蓝台身 + 白色雪顶
  for (const p of s.platforms) {
    const h = p.y >= 336 ? SNOW_H - p.y : 12
    snowRRect(ctx, p.x, p.y, p.w, h, 6, dark ? "#3D6E96" : "#8FCBEE")
    snowRRect(ctx, p.x, p.y, p.w, 6, 3, "#FFFFFF")
  }
  // 飞出的小雪球
  for (const sh of s.shots) {
    snowCircle(ctx, sh.x, sh.y, 5, "#FFFFFF", "#7FD8FF", 1.6)
  }
  // 敌人
  for (const e of s.enemies) {
    if (e.state === "gone") continue
    if (e.state === "frozen" || e.state === "rolling") {
      const cx = e.x + SNOW_BALL_R
      const cy = e.y + SNOW_BALL_R
      snowCircle(ctx, cx, cy, SNOW_BALL_R, "#FFFFFF", "#BFE6FF", 2.5)
      // 滚动弧线
      ctx.beginPath()
      ctx.arc(cx, cy, SNOW_BALL_R - 5, e.x / 14, e.x / 14 + Math.PI * 1.25)
      ctx.strokeStyle = "#BFE6FF"
      ctx.lineWidth = 2.5
      ctx.stroke()
      // 露出一只眼睛
      snowCircle(ctx, cx + 4, cy - 5, 4.5, "#FFFFFF", "#7A5CFF", 1.6)
      snowCircle(ctx, cx + 4, cy - 5, 2, "#2B2B33")
      continue
    }
    const cx = e.x + SNOW_ENEMY_W / 2
    const cy = e.y + SNOW_ENEMY_H / 2 + 1
    // 小角
    ctx.beginPath()
    ctx.moveTo(cx - 9, e.y + 5)
    ctx.lineTo(cx - 13, e.y - 4)
    ctx.lineTo(cx - 3, e.y + 2)
    ctx.closePath()
    ctx.fillStyle = "#FFD166"
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(cx + 9, e.y + 5)
    ctx.lineTo(cx + 13, e.y - 4)
    ctx.lineTo(cx + 3, e.y + 2)
    ctx.closePath()
    ctx.fill()
    // 圆滚滚的紫色身体
    ctx.beginPath()
    ctx.ellipse(cx, cy, 13, 12, 0, 0, Math.PI * 2)
    ctx.fillStyle = "#7A5CFF"
    ctx.fill()
    // 独眼（瞳孔朝移动方向）
    snowCircle(ctx, cx, cy - 3, 6.5, "#FFFFFF")
    snowCircle(ctx, cx + Math.sign(e.vx) * 2.4, cy - 3, 3, "#2B2B33")
    // 小嘴
    ctx.beginPath()
    ctx.arc(cx, cy + 5, 4, 0.15 * Math.PI, 0.85 * Math.PI)
    ctx.strokeStyle = "#FFFFFF"
    ctx.lineWidth = 2
    ctx.stroke()
    // 冻住的程度：白色从脚底往上盖
    if (e.freeze > 0) {
      const coverH = (SNOW_ENEMY_H * e.freeze) / 3
      snowRRect(ctx, e.x - 1, e.y + SNOW_ENEMY_H - coverH, SNOW_ENEMY_W + 2, coverH, 6, "rgba(255,255,255,0.82)")
      snowCircle(ctx, cx, e.y + 1, 7, "rgba(255,255,255,0.9)")
    }
  }
  // 玩家小雪人（无敌时闪烁）
  const pl = s.player
  const blink = pl.invuln > 0 && s.frame % 6 < 3
  const body = blink ? "rgba(255,255,255,0.45)" : "#FFFFFF"
  const cx = pl.x + SNOW_PLAYER_W / 2
  // 树枝手臂
  ctx.beginPath()
  ctx.moveTo(cx - 8, pl.y + 20)
  ctx.lineTo(cx - 17, pl.y + 13)
  ctx.moveTo(cx + 8, pl.y + 20)
  ctx.lineTo(cx + 17, pl.y + 13)
  ctx.strokeStyle = "#8A5A33"
  ctx.lineWidth = 2.6
  ctx.lineCap = "round"
  ctx.stroke()
  snowCircle(ctx, cx, pl.y + 24, 10.5, body, "#BFE6FF", 1.6)
  snowCircle(ctx, cx, pl.y + 9, 8, body, "#BFE6FF", 1.6)
  // 红围巾
  snowRRect(ctx, cx - 8, pl.y + 14.5, 16, 4.5, 2, "#FF5C7A")
  snowRRect(ctx, cx - pl.face * 9 - 2, pl.y + 17, 4.5, 8, 2, "#FF5C7A")
  // 眼睛 + 胡萝卜鼻子（朝向）
  snowCircle(ctx, cx + pl.face * 2 - 3, pl.y + 7.5, 1.5, "#2B2B33")
  snowCircle(ctx, cx + pl.face * 2 + 3, pl.y + 7.5, 1.5, "#2B2B33")
  ctx.beginPath()
  ctx.moveTo(cx + pl.face * 3, pl.y + 9.5)
  ctx.lineTo(cx + pl.face * 13, pl.y + 11)
  ctx.lineTo(cx + pl.face * 3, pl.y + 12.5)
  ctx.closePath()
  ctx.fillStyle = "#F07B3F"
  ctx.fill()
  // 纽扣
  snowCircle(ctx, cx, pl.y + 23, 1.6, "#2B2B33")
  snowCircle(ctx, cx, pl.y + 28, 1.6, "#2B2B33")
}

// 舞台手势判定（纯函数，可测）：dx/dy 为拖动总位移（pt）
export const SNOW_GESTURE_MOVE_MIN = 16 // 横拖超过此距离开始连续走
export const SNOW_GESTURE_JUMP_MIN = 28 // 上滑超过此距离跳跃
export const SNOW_GESTURE_TAP_MAX = 10 // 位移小于此视为点按（射雪球）

/** 横拖方向：位移太小或纵向占主导时返回 0（忽略，不窜步） */
export function snowGestureMove(dx: number, dy: number): number {
  if (Math.abs(dx) < SNOW_GESTURE_MOVE_MIN) return 0
  if (Math.abs(dx) < Math.abs(dy) * 0.7) return 0
  return dx > 0 ? 1 : -1
}

/** 上滑跳跃：向上位移够大且纵向占主导（斜上滑时也可与横走并存） */
export function snowGestureJump(dx: number, dy: number): boolean {
  return dy <= -SNOW_GESTURE_JUMP_MIN && Math.abs(dy) > Math.abs(dx)
}

/** 点按：总位移很小，松手时射雪球 */
export function snowGestureTap(dx: number, dy: number): boolean {
  return Math.abs(dx) < SNOW_GESTURE_TAP_MAX && Math.abs(dy) < SNOW_GESTURE_TAP_MAX
}

// ============================================================
// 雪上兄弟：界面
// 操作方式（Kyle 真机反馈）：方向键点按走一步（12pt），按住不动（≥0.2s）连续走、
// 松手停。舞台手势（与按钮共用同一 held 状态机）：按住左右拖动连续走、松手停，
// 上滑跳跃，点按舞台射雪球。按钮保留兜底：平台跳跃/推球需要精确点按步距。
// 舞台左右各内缩 ≥18pt，不压屏幕左边缘，左边缘右滑退出不与舞台拖动冲突；
// 另加守卫：从舞台最左 4pt 内起滑不触发手势，把边缘让给系统退出手势。
// ============================================================

export function SnowBroGame({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const stateRef = useRef<SnowState>(makeSnowState(1))
  const inputRef = useRef<{ move: number; step: number }>({ move: 0, step: 0 })
  const runningRef = useRef(false)
  const pressedRef = useRef<Set<number>>(new Set()) // 当前按住的方向键
  const heldRef = useRef<Set<number>>(new Set()) // 已触发连续移动的方向键
  const jumpBufferRef = useRef(0) // 跳跃缓冲帧数：落地前点跳不丢
  const shootBufferRef = useRef(0) // 射击缓冲：冷却中点射不丢
  const gestureDirRef = useRef(0) // 舞台横拖当前方向（与方向键 held 共用 move 输出）
  const gestureJumpedRef = useRef(false) // 本次舞台手势是否已触发跳跃（一次手势只跳一次）
  const gestureActiveRef = useRef(false) // 本次舞台手势是否已确认（防点按误射/重复结算）
  const feedbackRef = useRef(feedback)
  feedbackRef.current = feedback
  const [running, setRunning] = useState(false)
  const [moveDir, setMoveDir] = useState(0)
  const [, setTick] = useState(0)
  const [best, setBest] = useSavedState("best.snowbro", 0)
  const bestRef = useRef(best)
  bestRef.current = Math.max(bestRef.current, best)

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => {
      const s = stateRef.current
      let jump = false
      if (jumpBufferRef.current > 0) {
        if (s.player.grounded) {
          jump = true
          jumpBufferRef.current = 0
        } else jumpBufferRef.current--
      }
      let shoot = false
      if (shootBufferRef.current > 0) {
        if (s.player.cooldown <= 0 && s.shots.length < 3) {
          shoot = true
          shootBufferRef.current = 0
        } else shootBufferRef.current--
      }
      const events = stepSnowGame(s, {
        move: inputRef.current.move,
        jump,
        shoot,
        step: inputRef.current.step,
      })
      inputRef.current.step = 0
      if (events.length > 0) {
        const priority: SnowEvent[] = ["over", "clear", "hurt", "kill", "frozen", "push", "freeze", "shoot"]
        const top = priority.find((p) => events.includes(p))
        if (top === "over") feedbackRef.current("error")
        else if (top === "clear") feedbackRef.current("win")
        else if (top === "hurt") feedbackRef.current("error")
        else if (top === "kill") feedbackRef.current("boom")
        else if (top === "frozen" || top === "push") feedbackRef.current("pop")
        else if (top === "freeze") feedbackRef.current("flip")
        else if (top === "shoot") feedbackRef.current("tap")
      }
      if (s.score > bestRef.current) {
        bestRef.current = s.score
        setBest(s.score)
      }
      if (s.phase !== "playing") {
        // 过关/结束立刻清输入与高亮：还按着方向键也不会窜步或卡高亮
        runningRef.current = false
        resetInput()
        setRunning(false)
      }
      setTick((t) => t + 1)
    }, 50)
    return () => clearInterval(timer)
  }, [running])

  const s = stateRef.current

  function resetInput() {
    inputRef.current = { move: 0, step: 0 }
    pressedRef.current.clear()
    heldRef.current.clear()
    gestureDirRef.current = 0
    gestureJumpedRef.current = false
    gestureActiveRef.current = false
    jumpBufferRef.current = 0
    shootBufferRef.current = 0
    setMoveDir(0)
  }

  // 方向键按下：先走一步；按住满 200ms 由 perform 开启连续移动；松手停。
  // 未运行（未开始/暂停/过关）时按键一律忽略，防开始/恢复瞬间窜步；
  // 左右同时按：后按的方向优先，松开后若另一边还按住则恢复那一边。
  // move 输出统一计算：舞台横拖优先，其次仍按住的方向键（后按的优先）。
  // 任一来源松开时另一来源还按着就恢复，不停步也不窜步。
  function syncMove() {
    let move = gestureDirRef.current
    if (move === 0) {
      const held = [...heldRef.current].filter((d) => pressedRef.current.has(d))
      move = held.length ? held[held.length - 1] : 0
    }
    inputRef.current.move = move
    setMoveDir(move !== 0 ? move : pressedRef.current.size ? [...pressedRef.current][pressedRef.current.size - 1] : 0)
  }

  function pressDir(dir: number, pressing: boolean) {
    if (pressing) {
      if (!runningRef.current) return
      pressedRef.current.add(dir)
      inputRef.current.step = dir
      setMoveDir(dir)
    } else {
      pressedRef.current.delete(dir)
      heldRef.current.delete(dir)
      // step 不清：快速点按时松手可能早于下一帧，这一步仍要走完
      syncMove()
    }
  }
  function holdDir(dir: number) {
    // 暂停/重开已清 pressed 时，迟到的 perform 不得把移动重新打开
    if (!runningRef.current || !pressedRef.current.has(dir)) return
    heldRef.current.add(dir)
    syncMove()
  }

  // ---- 舞台手势：横拖连续走 / 上滑跳 / 点按射，与按钮共用状态机 ----
  function stageDragChanged(details: any) {
    if (!runningRef.current) return
    // 舞台最左 4pt 内起滑让给系统左边缘退出手势
    if (details.startLocation && details.startLocation.x < 4) return
    const dx = details.translation.width
    const dy = details.translation.height
    if (!gestureJumpedRef.current && snowGestureJump(dx, dy)) {
      gestureJumpedRef.current = true
      gestureActiveRef.current = true
      jumpBufferRef.current = 4
    }
    const dir = snowGestureMove(dx, dy)
    if (dir !== 0 && dir !== gestureDirRef.current) {
      gestureDirRef.current = dir
      gestureActiveRef.current = true
      syncMove()
    }
  }
  function stageDragEnded(details: any) {
    const wasActive = gestureActiveRef.current
    const dx = details.translation.width
    const dy = details.translation.height
    gestureDirRef.current = 0
    gestureJumpedRef.current = false
    gestureActiveRef.current = false
    if (!runningRef.current) {
      syncMove()
      return
    }
    // 点按舞台（未触发拖动/上滑且位移很小）= 射雪球；拖动松手只停步，不误射
    if (!wasActive && snowGestureTap(dx, dy) && !(details.startLocation && details.startLocation.x < 4)) {
      shootBufferRef.current = 4
    }
    syncMove()
  }

  const stat = (label: string, value: string, color?: string) => (
    <VStack spacing={2} frame={{ width: 72 }}>
      <Text font={12} foregroundStyle={pal.sub} lineLimit={1} frame={{ width: 72 }} multilineTextAlignment="center">
        {label}
      </Text>
      <Text
        font={19}
        fontWeight="bold"
        foregroundStyle={color || pal.text}
        lineLimit={1}
        frame={{ width: 72 }}
        multilineTextAlignment="center"
      >
        {value}
      </Text>
    </VStack>
  )

  // 方向键专用覆盖层：整面透明填充接长按手势（HitLayer 只有 onTapGesture，接不住按住）
  // overlay 尺寸只撑到子内容大小、不铺满父 frame（真机实测），覆盖层必须定死宽高与按钮一致
  const pressLayer = (dir: number) => (
    <VStack
      frame={{ width: 76, height: 64 }}
      background={{ style: "rgba(0,0,0,0.001)", shape: { type: "rect", cornerRadius: 18 } }}
      onLongPressGesture={{
        minDuration: 200, // 官方文档：毫秒
        perform: () => holdDir(dir),
        onPressingChanged: (pressing: boolean) => pressDir(dir, pressing),
      }}
    >
      {/* 透明子视图撑满整钮：空 VStack 长按区可能只剩背景大小 */}
      <VStack frame={{ width: 76, height: 64 }}>
        <Text font={1} foregroundStyle="rgba(0,0,0,0)" lineLimit={1}>
          ·
        </Text>
      </VStack>
    </VStack>
  )

  const controlBtn = (
    symbol: string,
    label: string,
    active: boolean,
    action: () => void,
    dir?: number
  ) => (
    <VStack
      spacing={1}
      frame={{ width: 76, height: 64 }}
      background={{
        style: active ? pal.accent : pal.chip,
        shape: { type: "rect", cornerRadius: 18 },
      }}
      overlay={dir ? pressLayer(dir) : <HitLayer action={action} radius={18} width={76} height={64} />}
    >
      {/* 子内容铺满整个 76x64：overlay 点击层只撑到子内容大小，只放文字时上下边缘点不动 */}
      <VStack spacing={1} frame={{ width: 76, height: 64 }}>
        <Text
          font={24}
          fontWeight="bold"
          foregroundStyle={active ? pal.accentText : pal.text}
          lineLimit={1}
          frame={{ width: 76 }}
          multilineTextAlignment="center"
        >
          {symbol}
        </Text>
        <Text
          font={11}
          foregroundStyle={active ? pal.accentText : pal.sub}
          lineLimit={1}
          minScaleFactor={0.8}
          frame={{ width: 76 }}
          multilineTextAlignment="center"
        >
          {label}
        </Text>
      </VStack>
    </VStack>
  )

  const hearts = "♥".repeat(Math.max(0, s.lives)) + "♡".repeat(Math.max(0, 3 - s.lives))

  return (
    <Screen pal={pal} title={L("雪上兄弟", "雪上兄弟", "Snow Bros")} onBack={onBack}>
      <GlassCard pal={pal} padding={12}>
        <HStack spacing={4} frame={{ maxWidth: "infinity" }}>
          <Spacer />
          {stat(L("关卡", "關卡", "Stage"), String(s.level))}
          {stat(L("分数", "分數", "Score"), String(s.score))}
          {stat(L("最高分", "最高分", "Best"), String(Math.max(best, s.score)))}
          {stat(L("生命", "生命", "Lives"), hearts, "#FF5C7A")}
          <Spacer />
        </HStack>
      </GlassCard>

      {/* GeometryReader 不支持 frame：外层 VStack 定死高度，proxy 只读宽度算缩放（375 屏舞台 354>内容宽 339） */}
      <VStack frame={{ maxWidth: "infinity", height: SNOW_H }}>
        <GeometryReader>
          {(proxy: any) => {
            const stageW = Math.min(SNOW_W, proxy.size.width)
            const scale = stageW / SNOW_W
            return (
              <VStack frame={{ maxWidth: "infinity", height: SNOW_H }}>
                <ZStack
                  frame={{ width: stageW, height: SNOW_H * scale }}
                  onDragGesture={{ minDistance: 0, onChanged: stageDragChanged, onEnded: stageDragEnded }}
                >
                  <Canvas
                    frame={{ width: stageW, height: SNOW_H * scale }}
                    opaque={false}
                    draw={(ctx: Ctx) => {
                      ctx.save()
                      ctx.scale(scale, scale)
                      drawSnowStage(ctx, stateRef.current, pal)
                      ctx.restore()
                    }}
                  />
                </ZStack>
              </VStack>
            )
          }}
        </GeometryReader>
      </VStack>

      {s.phase === "clear" ? (
        <ResultBanner
          pal={pal}
          text={L("🎉 过关！", "🎉 過關！", "🎉 Stage clear!")}
          sub={L(`分数 ${s.score}`, `分數 ${s.score}`, `Score ${s.score}`)}
        />
      ) : s.phase === "over" ? (
        <ResultBanner
          pal={pal}
          text={L("游戏结束", "遊戲結束", "Game over")}
          sub={L(
            `到达第 ${s.level} 关 · 分数 ${s.score}`,
            `到達第 ${s.level} 關 · 分數 ${s.score}`,
            `Reached stage ${s.level} · Score ${s.score}`
          )}
        />
      ) : null}

      <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
        {controlBtn("◀", L("左移", "左移", "Left"), moveDir === -1, () => {}, -1)}
        {controlBtn("▶", L("右移", "右移", "Right"), moveDir === 1, () => {}, 1)}
        <Spacer />
        {controlBtn("↑", L("跳跃", "跳躍", "Jump"), false, () => {
          if (runningRef.current) jumpBufferRef.current = 4
        })}
        {controlBtn("◎", L("射雪球", "射雪球", "Shoot"), false, () => {
          if (runningRef.current) shootBufferRef.current = 4
        })}
      </HStack>

      <PrimaryButton
        pal={pal}
        title={
          s.phase === "clear"
            ? L("下一关", "下一關", "Next stage")
            : s.phase === "over"
              ? L("重新开始", "重新開始", "Play again")
              : running
                ? L("暂停", "暫停", "Pause")
                : s.frame === 0
                  ? L("开始游戏", "開始遊戲", "Start")
                  : L("继续", "繼續", "Resume")
        }
        action={() => {
          if (s.phase === "clear") {
            stateRef.current = makeSnowState(s.level + 1, s.score, s.lives)
            resetInput()
            runningRef.current = true
            setRunning(true)
            setTick((t) => t + 1)
            feedback("pop")
          } else if (s.phase === "over") {
            stateRef.current = makeSnowState(1)
            resetInput()
            runningRef.current = true
            setRunning(true)
            setTick((t) => t + 1)
            feedback("pop")
          } else {
            resetInput()
            runningRef.current = !running
            setRunning((r) => !r)
            feedback(running ? "tap" : "pop")
          }
        }}
      />

      <HStack frame={{ maxWidth: "infinity" }}>
        <Spacer />
        <Chip
          pal={pal}
          title={L("从第一关重开", "從第一關重開", "Restart from stage 1")}
          action={() => {
            stateRef.current = makeSnowState(1)
            resetInput()
            runningRef.current = false
            setRunning(false)
            setTick((t) => t + 1)
            feedback("tap")
          }}
        />
        <Spacer />
      </HStack>

      <Hint
        pal={pal}
        text={L(
          "舞台手势：按住左右拖动连续走、松手停，上滑跳跃，点按舞台射雪球。也可以用按钮：点 ◀ ▶ 走一步、按住连续走，↑ 跳跃，◎ 射雪球。敌人冻满 3 发后撞上去，雪球滚动撞飞其他敌人得分，全部清除过关。",
          "舞台手勢：按住左右拖動連續走、鬆手停，上滑跳躍，點按舞台射雪球。也可以用按鈕：點 ◀ ▶ 走一步、按住連續走，↑ 跳躍，◎ 射雪球。敵人凍滿 3 發後撞上去，雪球滾動撞飛其他敵人得分，全部清除過關。",
          "Stage gestures: drag left/right to walk, release to stop; swipe up to jump; tap the stage to shoot. Buttons also work: tap ◀ ▶ to step, hold to walk, ↑ jumps, ◎ shoots. Freeze an enemy 3 times, then bump it to roll the snowball through the rest."
        )}
      />
    </Screen>
  )
}
