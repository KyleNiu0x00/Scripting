/**
 * games_e.tsx — 小游戏 · 玩法组 E
 * 俄罗斯方块 / 消消乐 / 叠罗汉
 * 全部原创实现：图形 Canvas 代码绘制，无网络、无外部素材。
 * 纯逻辑函数均已导出，供集成测试直接调用。
 */

import { Canvas, GeometryReader, HStack, Spacer, Text, VStack, ZStack, useEffect, useRef, useState } from "scripting"
import { Palette, ToolProps, makeL, useSavedState } from "./theme"
import { GlassCard, Hint, HitLayer, PrimaryButton, ResultBanner, Screen } from "./ui"

type Props = ToolProps & { onBack: () => void }
type Rng = () => number

/** 卸载时清掉登记过的 timer */
function useTimerBag() {
  const bag = useRef<any[]>([])
  useEffect(
    () => () => {
      bag.current.forEach((t) => {
        clearInterval(t)
        clearTimeout(t)
      })
      bag.current = []
    },
    [],
  )
  return bag
}

/** 整面可点的大按钮（死宽高 + HitLayer，不用 Button 包） */
function BigButton({
  pal,
  title,
  width,
  action,
  accent,
}: {
  pal: Palette
  title: string
  width: number
  action: () => void
  accent?: boolean
}) {
  return (
    <VStack
      frame={{ width, height: 52 }}
      overlay={<HitLayer action={action} radius={16} width={width} height={52} />}
      background={{ style: accent ? pal.accent : pal.chip, shape: { type: "rect", cornerRadius: 16 } }}
    >
      {/* 子视图铺满 frame，否则 overlay 点击层只撑到文字大小（华容道真机教训） */}
      <VStack frame={{ width, height: 52 }}>
        <Text
          font={16}
          fontWeight="bold"
          foregroundStyle={accent ? pal.accentText : pal.text}
          lineLimit={1}
          minScaleFactor={0.8}
          frame={{ maxWidth: "infinity" }}
          multilineTextAlignment="center"
        >
          {title}
        </Text>
      </VStack>
    </VStack>
  )
}

/** 右侧小统计行：标签 + 数值 */
function StatRow({ pal, label, value }: { pal: Palette; label: string; value: string }) {
  return (
    <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
      <Text font={13} foregroundStyle={pal.sub} lineLimit={1}>
        {label}
      </Text>
      <Spacer />
      <Text font={16} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1}>
        {value}
      </Text>
    </HStack>
  )
}

/** Canvas 圆角矩形路径 */
function rr(ctx: any, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.lineTo(x + w - rad, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad)
  ctx.lineTo(x + w, y + h - rad)
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h)
  ctx.lineTo(x + rad, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad)
  ctx.lineTo(x, y + rad)
  ctx.quadraticCurveTo(x, y, x + rad, y)
  ctx.closePath()
}

// ================================================================ 俄罗斯方块

export const TETRIS_COLS = 10
export const TETRIS_ROWS = 20

/** 7 种方块（I O T S Z J L），矩阵已裁边 */
export const TETRIS_SHAPES: number[][][] = [
  [[1, 1, 1, 1]],
  [
    [1, 1],
    [1, 1],
  ],
  [
    [0, 1, 0],
    [1, 1, 1],
  ],
  [
    [0, 1, 1],
    [1, 1, 0],
  ],
  [
    [1, 1, 0],
    [0, 1, 1],
  ],
  [
    [1, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, 0, 1],
    [1, 1, 1],
  ],
]

/** 每种方块的原创配色 */
export const TETRIS_COLORS = ["#2EC5E8", "#F5C542", "#9B5CFF", "#2FBF71", "#FF5C7A", "#3E7BFF", "#FF8A3D"]

export type TetrisPiece = { type: number; shape: number[][]; x: number; y: number }
export type TetrisStatus = "playing" | "paused" | "over"
export type TetrisGameState = {
  board: number[][]
  cur: TetrisPiece
  next: number
  bag: number[]
  score: number
  lines: number
  status: TetrisStatus
}

export function tetrisEmptyBoard(): number[][] {
  return Array.from({ length: TETRIS_ROWS }, () => Array(TETRIS_COLS).fill(0))
}

/** 顺时针旋转矩阵 */
export function tetrisRotateShape(shape: number[][]): number[][] {
  const h = shape.length
  const w = shape[0].length
  const out: number[][] = Array.from({ length: w }, () => Array(h).fill(0))
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      out[c][h - 1 - r] = shape[r][c]
    }
  }
  return out
}

/** 碰撞检测：越左右/底边或与已落方块重叠即碰撞；y<0 的格子不算 */
export function tetrisCollides(board: number[][], shape: number[][], x: number, y: number): boolean {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue
      const bx = x + c
      const by = y + r
      if (bx < 0 || bx >= TETRIS_COLS || by >= TETRIS_ROWS) return true
      if (by >= 0 && board[by][bx]) return true
    }
  }
  return false
}

/** 把方块写进棋盘（返回新棋盘，value = type+1） */
export function tetrisMerge(board: number[][], shape: number[][], x: number, y: number, value: number): number[][] {
  const out = board.map((row) => row.slice())
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue
      const by = y + r
      const bx = x + c
      if (by >= 0 && by < TETRIS_ROWS && bx >= 0 && bx < TETRIS_COLS) out[by][bx] = value
    }
  }
  return out
}

/** 消行：返回新棋盘与消掉的行数 */
export function tetrisClearLines(board: number[][]): { board: number[][]; cleared: number } {
  const kept = board.filter((row) => row.some((v) => v === 0))
  const cleared = TETRIS_ROWS - kept.length
  const fresh = Array.from({ length: cleared }, () => Array(TETRIS_COLS).fill(0))
  return { board: [...fresh, ...kept.map((row) => row.slice())], cleared }
}

/** 消行计分：1/2/3/4 行 = 100/300/500/800 × 等级 */
export function tetrisScoreForLines(cleared: number, level: number): number {
  const base = [0, 100, 300, 500, 800][Math.min(cleared, 4)] || 0
  return base * level
}

export function tetrisLevelForLines(lines: number): number {
  return Math.floor(lines / 10) + 1
}

/** 下落间隔：等级越高越快，下限 90ms */
export function tetrisDropMs(level: number): number {
  return Math.max(90, 650 - (level - 1) * 55)
}

/** 7-bag：洗好的 0..6，保证每 7 个方块各种各来一个 */
export function tetrisMakeBag(rng: Rng = Math.random): number[] {
  const bag = [0, 1, 2, 3, 4, 5, 6]
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const t = bag[i]
    bag[i] = bag[j]
    bag[j] = t
  }
  return bag
}

function tetrisSpawn(type: number): TetrisPiece {
  const shape = TETRIS_SHAPES[type].map((row) => row.slice())
  return { type, shape, x: Math.floor((TETRIS_COLS - shape[0].length) / 2), y: 0 }
}

export function tetrisNewGame(rng: Rng = Math.random): TetrisGameState {
  const bag = tetrisMakeBag(rng)
  const curType = bag[0]
  const next = bag[1]
  return {
    board: tetrisEmptyBoard(),
    cur: tetrisSpawn(curType),
    next,
    bag: bag.slice(2),
    score: 0,
    lines: 0,
    status: "playing",
  }
}

/** 锁定当前方块 → 消行计分 → 生成下一个；生成即碰撞则结束 */
export function tetrisLockAndSpawn(state: TetrisGameState, rng: Rng = Math.random): TetrisGameState {
  const merged = tetrisMerge(state.board, state.cur.shape, state.cur.x, state.cur.y, state.cur.type + 1)
  const { board, cleared } = tetrisClearLines(merged)
  const level = tetrisLevelForLines(state.lines)
  const score = state.score + tetrisScoreForLines(cleared, level)
  const lines = state.lines + cleared
  let bag = state.bag.slice()
  if (bag.length === 0) bag = tetrisMakeBag(rng)
  const cur = tetrisSpawn(state.next)
  const next = bag[0]
  bag = bag.slice(1)
  const over = tetrisCollides(board, cur.shape, cur.x, cur.y)
  return { board, cur, next, bag, score, lines, status: over ? "over" : "playing" }
}

/** 定时器一步：能落则落，不能落则锁定 */
export function tetrisDropStep(state: TetrisGameState, rng: Rng = Math.random): TetrisGameState {
  if (state.status !== "playing") return state
  const { cur } = state
  if (!tetrisCollides(state.board, cur.shape, cur.x, cur.y + 1)) {
    return { ...state, cur: { ...cur, y: cur.y + 1 } }
  }
  return tetrisLockAndSpawn(state, rng)
}

export function tetrisMove(state: TetrisGameState, dx: number): TetrisGameState {
  if (state.status !== "playing") return state
  const { cur } = state
  if (tetrisCollides(state.board, cur.shape, cur.x + dx, cur.y)) return state
  return { ...state, cur: { ...cur, x: cur.x + dx } }
}

/** 旋转，带踢墙（0,-1,1,-2,2,-3,3；I 贴右墙竖转横需 -3） */
export function tetrisRotate(state: TetrisGameState): TetrisGameState {
  if (state.status !== "playing") return state
  const { cur } = state
  const shape = tetrisRotateShape(cur.shape)
  for (const kick of [0, -1, 1, -2, 2, -3, 3]) {
    if (!tetrisCollides(state.board, shape, cur.x + kick, cur.y)) {
      return { ...state, cur: { ...cur, shape, x: cur.x + kick } }
    }
  }
  return state
}

/** 软降：落一格 +1 分；落不动则锁定 */
export function tetrisSoftDrop(state: TetrisGameState, rng: Rng = Math.random): TetrisGameState {
  if (state.status !== "playing") return state
  const { cur } = state
  if (!tetrisCollides(state.board, cur.shape, cur.x, cur.y + 1)) {
    return { ...state, score: state.score + 1, cur: { ...cur, y: cur.y + 1 } }
  }
  return tetrisLockAndSpawn(state, rng)
}

/** 直落：每落一格 +2 分，落地锁定 */
export function tetrisHardDrop(state: TetrisGameState, rng: Rng = Math.random): TetrisGameState {
  if (state.status !== "playing") return state
  const { cur } = state
  let y = cur.y
  while (!tetrisCollides(state.board, cur.shape, cur.x, y + 1)) y++
  const dropped = { ...state, score: state.score + (y - cur.y) * 2, cur: { ...cur, y } }
  return tetrisLockAndSpawn(dropped, rng)
}

/** 落点影子 y（直落预览） */
export function tetrisGhostY(state: TetrisGameState): number {
  const { cur } = state
  let y = cur.y
  while (!tetrisCollides(state.board, cur.shape, cur.x, y + 1)) y++
  return y
}

// ---- 手势判定纯函数（Kyle 指定改手势操作） ----
// 点按（位移 <12pt）= 旋转；小滑动（12–24pt）忽略，防误触；
// 主轴位移 ≥24pt 判定方向：下滑直落、上滑软降、左右滑按距离移格。
export type TetrisGestureAction = "tap" | "left" | "right" | "up" | "down" | "none"

export function tetrisGestureAction(dx: number, dy: number): TetrisGestureAction {
  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  const max = Math.max(ax, ay)
  if (max < 12) return "tap"
  if (max < 24) return "none"
  if (ax > ay) return dx > 0 ? "right" : "left"
  return dy > 0 ? "down" : "up"
}

/** 左右滑动距离换算移动格数：每滑过一格宽（18pt）移一格，跟手 */
export function tetrisSwipeCells(dx: number, pitch = 18): number {
  return Math.trunc(dx / pitch)
}

const T_CELL = 17
const T_GAP = 1
const T_BOARD_W = TETRIS_COLS * T_CELL + (TETRIS_COLS - 1) * T_GAP
const T_BOARD_H = TETRIS_ROWS * T_CELL + (TETRIS_ROWS - 1) * T_GAP

export function TetrisGame({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [game, setGame] = useState<TetrisGameState>(() => tetrisNewGame())
  const [best, setBest] = useSavedState("best.tetris", 0)
  const gameRef = useRef(game)
  gameRef.current = game
  const bestRef = useRef(best)
  bestRef.current = best

  const level = tetrisLevelForLines(game.lines)

  function apply(next: TetrisGameState, suppressLineFeedback = false) {
    const prev = gameRef.current
    gameRef.current = next
    setGame(next)
    if (!suppressLineFeedback && next.lines > prev.lines) feedback(next.lines - prev.lines >= 4 ? "win" : "pop")
    if (next.score > bestRef.current) {
      bestRef.current = next.score
      setBest(next.score)
    }
    if (next.status === "over" && prev.status !== "over") feedback("boom")
  }

  /** 移动/旋转：真动了才响，避免暂停/结束/顶墙时空响 */
  function nudge(next: TetrisGameState) {
    if (next !== gameRef.current) feedback("tap")
    apply(next)
  }

  // 定时下落：状态/等级变化时重建 interval，卸载自动清理
  useEffect(() => {
    if (game.status !== "playing") return
    const iv = setInterval(() => {
      apply(tetrisDropStep(gameRef.current))
    }, tetrisDropMs(level))
    return () => clearInterval(iv)
  }, [game.status, level])

  function restart() {
    feedback("flip")
    apply(tetrisNewGame())
  }

  // 手势状态：一次触摸只锁定一个轴向，防斜滑乱跳
  const dragRef = useRef<{ axis: "" | "h" | "v"; cells: number; fired: boolean }>({
    axis: "",
    cells: 0,
    fired: false,
  })

  function hardDropGesture() {
    const g = gameRef.current
    if (g.status !== "playing") return
    const next = tetrisHardDrop(g)
    feedback(next.lines - g.lines >= 4 ? "win" : "pop")
    apply(next, true)
  }

  function onBoardDrag(details: any) {
    if (gameRef.current.status !== "playing") return
    const t = details.translation
    const drag = dragRef.current
    if (!drag.axis) {
      const action = tetrisGestureAction(t.width, t.height)
      if (action === "left" || action === "right") drag.axis = "h"
      else if (action === "up" || action === "down") drag.axis = "v"
      else return
    }
    if (drag.axis === "h") {
      // 按滑动距离移格：滑多远移几格，可来回修正
      const cells = tetrisSwipeCells(t.width)
      let delta = cells - drag.cells
      drag.cells = cells
      while (delta !== 0) {
        const step = delta > 0 ? 1 : -1
        nudge(tetrisMove(gameRef.current, step))
        delta -= step
      }
    } else if (!drag.fired) {
      const action = tetrisGestureAction(t.width, t.height)
      if (action === "down") {
        drag.fired = true
        hardDropGesture()
      } else if (action === "up") {
        drag.fired = true
        apply(tetrisSoftDrop(gameRef.current))
      }
    }
  }

  function onBoardDragEnd(details: any) {
    const drag = dragRef.current
    const t = details.translation
    // 没触发任何滑动动作且位移很小 = 点按旋转；小滑动（none）不误转
    if (
      !drag.axis &&
      !drag.fired &&
      gameRef.current.status === "playing" &&
      tetrisGestureAction(t.width, t.height) === "tap"
    ) {
      nudge(tetrisRotate(gameRef.current))
    }
    dragRef.current = { axis: "", cells: 0, fired: false }
  }

  function togglePause() {
    const g = gameRef.current
    if (g.status === "playing") {
      feedback("tap")
      apply({ ...g, status: "paused" })
    } else if (g.status === "paused") {
      feedback("tap")
      apply({ ...g, status: "playing" })
    }
  }

  const ghostY = tetrisGhostY(game)

  return (
    <Screen pal={pal} title={L("俄罗斯方块", "俄羅斯方塊", "Tetris")} onBack={onBack}>
      <GlassCard pal={pal} padding={14}>
        {/* 手势区：整行（棋盘+右侧栏）可滑可点，透明底填充保证整面接手势 */}
        <HStack
          alignment="start"
          spacing={12}
          frame={{ maxWidth: "infinity", height: T_BOARD_H }}
          background={{ style: "rgba(0,0,0,0.001)", shape: { type: "rect", cornerRadius: 8 } }}
          onDragGesture={{ minDistance: 0, onChanged: onBoardDrag, onEnded: onBoardDragEnd }}
        >
          <Canvas
            frame={{ width: T_BOARD_W, height: T_BOARD_H }}
            opaque={false}
            draw={(ctx: any) => {
              // 棋盘底
              rr(ctx, 0, 0, T_BOARD_W, T_BOARD_H, 8)
              ctx.fillStyle = pal.dark ? "rgba(255,255,255,0.05)" : "rgba(23,20,31,0.05)"
              ctx.fill()
              const drawCell = (cx: number, cy: number, color: string, ghost: boolean) => {
                const px = cx * (T_CELL + T_GAP)
                const py = cy * (T_CELL + T_GAP)
                rr(ctx, px, py, T_CELL, T_CELL, 4)
                if (ghost) {
                  ctx.strokeStyle = color
                  ctx.lineWidth = 1.5
                  ctx.stroke()
                } else {
                  ctx.fillStyle = color
                  ctx.fill()
                  rr(ctx, px + 2, py + 2, T_CELL - 4, 5, 2)
                  ctx.fillStyle = "rgba(255,255,255,0.35)"
                  ctx.fill()
                }
              }
              for (let r = 0; r < TETRIS_ROWS; r++) {
                for (let c = 0; c < TETRIS_COLS; c++) {
                  const v = game.board[r][c]
                  if (v) drawCell(c, r, TETRIS_COLORS[v - 1], false)
                }
              }
              // 落点影子
              if (game.status === "playing" && ghostY !== game.cur.y) {
                const s = game.cur.shape
                for (let r = 0; r < s.length; r++) {
                  for (let c = 0; c < s[r].length; c++) {
                    if (s[r][c]) drawCell(game.cur.x + c, ghostY + r, TETRIS_COLORS[game.cur.type], true)
                  }
                }
              }
              // 当前方块
              const s = game.cur.shape
              for (let r = 0; r < s.length; r++) {
                for (let c = 0; c < s[r].length; c++) {
                  if (s[r][c] && game.cur.y + r >= 0) {
                    drawCell(game.cur.x + c, game.cur.y + r, TETRIS_COLORS[game.cur.type], false)
                  }
                }
              }
              if (game.status === "paused") {
                rr(ctx, 0, 0, T_BOARD_W, T_BOARD_H, 8)
                ctx.fillStyle = pal.dark ? "rgba(6,6,8,0.55)" : "rgba(242,240,250,0.55)"
                ctx.fill()
              }
            }}
          />
          <VStack spacing={10} frame={{ width: 104 }}>
            <Text font={13} fontWeight="semibold" foregroundStyle={pal.sub} lineLimit={1} frame={{ maxWidth: "infinity" }}>
              {L("下一个", "下一個", "Next")}
            </Text>
            <VStack
              frame={{ width: 104, height: 72 }}
              background={{ style: pal.chip, shape: { type: "rect", cornerRadius: 14 } }}
            >
              <Canvas
                frame={{ width: 88, height: 56 }}
                opaque={false}
                draw={(ctx: any) => {
                  const shape = TETRIS_SHAPES[game.next]
                  const cell = 15
                  const w = shape[0].length * (cell + 1) - 1
                  const h = shape.length * (cell + 1) - 1
                  const ox = (88 - w) / 2
                  const oy = (56 - h) / 2
                  for (let r = 0; r < shape.length; r++) {
                    for (let c = 0; c < shape[r].length; c++) {
                      if (!shape[r][c]) continue
                      rr(ctx, ox + c * (cell + 1), oy + r * (cell + 1), cell, cell, 4)
                      ctx.fillStyle = TETRIS_COLORS[game.next]
                      ctx.fill()
                      rr(ctx, ox + c * (cell + 1) + 2, oy + r * (cell + 1) + 2, cell - 4, 4, 2)
                      ctx.fillStyle = "rgba(255,255,255,0.35)"
                      ctx.fill()
                    }
                  }
                }}
              />
            </VStack>
            <StatRow pal={pal} label={L("分数", "分數", "Score")} value={String(game.score)} />
            <StatRow pal={pal} label={L("行数", "行數", "Lines")} value={String(game.lines)} />
            <StatRow pal={pal} label={L("等级", "等級", "Level")} value={String(level)} />
            <StatRow pal={pal} label={L("最高分", "最高分", "Best")} value={String(Math.max(best, game.score))} />
          </VStack>
        </HStack>

        {game.status === "over" ? (
          <ResultBanner
            pal={pal}
            text={L("游戏结束", "遊戲結束", "Game Over")}
            sub={L(
              `得分 ${game.score} · 消行 ${game.lines}`,
              `得分 ${game.score} · 消行 ${game.lines}`,
              `Score ${game.score} · Lines ${game.lines}`,
            )}
          />
        ) : null}

        <HStack spacing={8} frame={{ maxWidth: "infinity" }}>
          <Spacer />
          <BigButton
            pal={pal}
            width={150}
            title={game.status === "paused" ? L("▶ 继续", "▶ 繼續", "▶ Resume") : L("⏸ 暂停", "⏸ 暫停", "⏸ Pause")}
            action={togglePause}
          />
          <Spacer />
        </HStack>

        <PrimaryButton
          pal={pal}
          title={game.status === "over" ? L("再来一局", "再來一局", "Play Again") : L("重新开始", "重新開始", "Restart")}
          action={restart}
        />
        <Hint
          pal={pal}
          text={L(
            "操作说明：左右滑动移动，点按旋转，下滑直落，上滑软降。虚线框是落点，消 4 行得 800 分 × 等级。",
            "操作說明：左右滑動移動，點按旋轉，下滑直落，上滑軟降。虛線框是落點，消 4 行得 800 分 × 等級。",
            "How to play: swipe left/right to move, tap to rotate, swipe down to drop, swipe up for soft drop. The outline shows the landing spot.",
          )}
        />
      </GlassCard>
    </Screen>
  )
}

// ================================================================ 消消乐

export const MATCH3_SIZE = 8
export const MATCH3_KINDS = 6
export const MATCH3_STEPS = 30

/** 宝石配色（形状也各不相同，色盲友好） */
export const MATCH3_COLORS = ["#FF5C7A", "#FF8A3D", "#F5C542", "#2FBF71", "#3E7BFF", "#9B5CFF"]

export type Match3Board = number[][]

function match3RandomKind(rng: Rng): number {
  return Math.floor(rng() * MATCH3_KINDS)
}

/** 找所有三连及以上（横+竖），返回布尔掩码 */
export function match3FindMatches(board: Match3Board): boolean[][] {
  const n = board.length
  const mask: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false))
  // 横向
  for (let r = 0; r < n; r++) {
    let run = 1
    for (let c = 1; c <= n; c++) {
      if (c < n && board[r][c] === board[r][c - 1] && board[r][c] >= 0) {
        run++
      } else {
        if (run >= 3 && board[r][c - 1] >= 0) {
          for (let k = c - run; k < c; k++) mask[r][k] = true
        }
        run = 1
      }
    }
  }
  // 纵向
  for (let c = 0; c < n; c++) {
    let run = 1
    for (let r = 1; r <= n; r++) {
      if (r < n && board[r][c] === board[r - 1][c] && board[r][c] >= 0) {
        run++
      } else {
        if (run >= 3 && board[r - 1][c] >= 0) {
          for (let k = r - run; k < r; k++) mask[k][c] = true
        }
        run = 1
      }
    }
  }
  return mask
}

export function match3CountMatches(mask: boolean[][]): number {
  let count = 0
  for (const row of mask) for (const v of row) if (v) count++
  return count
}

/** 交换两格（返回新棋盘） */
export function match3Swap(board: Match3Board, a: [number, number], b: [number, number]): Match3Board {
  const out = board.map((row) => row.slice())
  const t = out[a[0]][a[1]]
  out[a[0]][a[1]] = out[b[0]][b[1]]
  out[b[0]][b[1]] = t
  return out
}

/** 是否还有能形成消除的交换（只试右/下邻居） */
export function match3HasMove(board: Match3Board): boolean {
  const n = board.length
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (c + 1 < n) {
        const swapped = match3Swap(board, [r, c], [r, c + 1])
        if (match3CountMatches(match3FindMatches(swapped)) > 0) return true
      }
      if (r + 1 < n) {
        const swapped = match3Swap(board, [r, c], [r + 1, c])
        if (match3CountMatches(match3FindMatches(swapped)) > 0) return true
      }
    }
  }
  return false
}

/** 消除掩码后下落补齐：每列保留未消宝石沉底，顶部随机补新 */
export function match3Collapse(board: Match3Board, mask: boolean[][], rng: Rng = Math.random): Match3Board {
  const n = board.length
  const out: Match3Board = Array.from({ length: n }, () => Array(n).fill(0))
  for (let c = 0; c < n; c++) {
    const kept: number[] = []
    for (let r = n - 1; r >= 0; r--) {
      if (!mask[r][c]) kept.push(board[r][c])
    }
    for (let r = n - 1, i = 0; r >= 0; r--, i++) {
      out[r][c] = i < kept.length ? kept[i] : match3RandomKind(rng)
    }
  }
  return out
}

/** 一次消除得分：每颗 10 分 × 连锁倍率，超过 3 颗每颗再 +20 × 倍率 */
export function match3ScoreForClear(count: number, chain: number): number {
  return count * 10 * chain + Math.max(0, count - 3) * 20 * chain
}

/** 一次性结算全部连锁（纯逻辑版，组件里用分步动画走同一套函数） */
export function match3Resolve(
  board: Match3Board,
  rng: Rng = Math.random,
): { board: Match3Board; score: number; chains: number; cleared: number } {
  let current = board.map((row) => row.slice())
  let score = 0
  let chains = 0
  let cleared = 0
  for (;;) {
    const mask = match3FindMatches(current)
    const count = match3CountMatches(mask)
    if (count === 0) break
    chains++
    cleared += count
    score += match3ScoreForClear(count, chains)
    current = match3Collapse(current, mask, rng)
  }
  return { board: current, score, chains, cleared }
}

/** 生成开局棋盘：无现成三消、且至少有一步可走 */
export function match3MakeBoard(rng: Rng = Math.random): Match3Board {
  for (let attempt = 0; attempt < 200; attempt++) {
    const board: Match3Board = Array.from({ length: MATCH3_SIZE }, () => Array(MATCH3_SIZE).fill(0))
    for (let r = 0; r < MATCH3_SIZE; r++) {
      for (let c = 0; c < MATCH3_SIZE; c++) {
        let kind = match3RandomKind(rng)
        // 避开与左二/上二同色，避免开局自消
        let guard = 0
        while (
          guard++ < 20 &&
          ((c >= 2 && board[r][c - 1] === kind && board[r][c - 2] === kind) ||
            (r >= 2 && board[r - 1][c] === kind && board[r - 2][c] === kind))
        ) {
          kind = match3RandomKind(rng)
        }
        board[r][c] = kind
      }
    }
    if (match3HasMove(board)) return board
  }
  // 极小概率兜底：确定性图案（已验证无三消且有步可走），不再返回随机盘
  return Array.from({ length: MATCH3_SIZE }, (_, r) =>
    Array.from({ length: MATCH3_SIZE }, (_, c) => ((r >> 1) + c) % MATCH3_KINDS),
  )
}

/** 死局洗牌：打乱现有宝石直到无三消且有步可走；多次失败则重开一盘 */
export function match3ShuffleBoard(board: Match3Board, rng: Rng = Math.random): Match3Board {
  const flat: number[] = []
  for (const row of board) for (const v of row) flat.push(v)
  for (let attempt = 0; attempt < 200; attempt++) {
    const shuffled = flat.slice()
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      const t = shuffled[i]
      shuffled[i] = shuffled[j]
      shuffled[j] = t
    }
    const candidate: Match3Board = []
    for (let r = 0; r < MATCH3_SIZE; r++) candidate.push(shuffled.slice(r * MATCH3_SIZE, (r + 1) * MATCH3_SIZE))
    if (match3CountMatches(match3FindMatches(candidate)) === 0 && match3HasMove(candidate)) return candidate
  }
  return match3MakeBoard(rng)
}

/** 宝石形状绘制：0圆 1菱形 2三角 3方块 4五角星 5六边形 */
function drawGem(ctx: any, cx: number, cy: number, r: number, kind: number, alpha: number) {
  ctx.globalAlpha = alpha
  ctx.beginPath()
  if (kind === 0) {
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
  } else if (kind === 1) {
    ctx.moveTo(cx, cy - r)
    ctx.lineTo(cx + r * 0.82, cy)
    ctx.lineTo(cx, cy + r)
    ctx.lineTo(cx - r * 0.82, cy)
    ctx.closePath()
  } else if (kind === 2) {
    ctx.moveTo(cx, cy - r)
    ctx.lineTo(cx + r * 0.95, cy + r * 0.8)
    ctx.lineTo(cx - r * 0.95, cy + r * 0.8)
    ctx.closePath()
  } else if (kind === 3) {
    const s = r * 0.88
    ctx.moveTo(cx - s, cy - s)
    ctx.lineTo(cx + s, cy - s)
    ctx.lineTo(cx + s, cy + s)
    ctx.lineTo(cx - s, cy + s)
    ctx.closePath()
  } else if (kind === 4) {
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.48
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const x = cx + rad * Math.cos(a)
      const y = cy + rad * Math.sin(a)
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.closePath()
  } else {
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3
      const x = cx + r * Math.cos(a)
      const y = cy + r * Math.sin(a)
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.closePath()
  }
  ctx.fillStyle = MATCH3_COLORS[kind]
  ctx.fill()
  // 高光
  ctx.beginPath()
  ctx.arc(cx - r * 0.32, cy - r * 0.36, r * 0.2, 0, Math.PI * 2)
  ctx.fillStyle = "rgba(255,255,255,0.55)"
  ctx.fill()
  ctx.globalAlpha = 1
}

/**
 * 滑动交换目标格纯函数：主轴位移 ≥20pt 判定方向，一次滑动只交换一次；
 * 小滑动返回 null（当点选处理），滑出棋盘边缘返回 null（无效，不扣步）。
 */
export function match3SwipeTarget(
  r: number,
  c: number,
  dx: number,
  dy: number,
  size = MATCH3_SIZE,
): [number, number] | null {
  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  if (Math.max(ax, ay) < 20) return null
  const tr = ax > ay ? r : r + (dy > 0 ? 1 : -1)
  const tc = ax > ay ? c + (dx > 0 ? 1 : -1) : c
  if (tr < 0 || tr >= size || tc < 0 || tc >= size) return null
  return [tr, tc]
}

type Match3Msg = "" | "nomatch" | "shuffle"

export function Match3Game({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [board, setBoard] = useState<Match3Board>(() => match3MakeBoard())
  const [selected, setSelected] = useState<[number, number] | null>(null)
  const [score, setScore] = useState(0)
  const [stepsLeft, setStepsLeft] = useState(MATCH3_STEPS)
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const [clearing, setClearing] = useState<boolean[][] | null>(null)
  const [chain, setChain] = useState(0)
  const [msg, setMsg] = useState<Match3Msg>("")
  const [best, setBest] = useSavedState("best.match3", 0)
  const bestRef = useRef(best)
  bestRef.current = best
  const timers = useTimerBag()
  // 交换锁：连锁/换回动画期间拒绝新交换，防连滑用旧棋盘重复结算
  const swapLockRef = useRef(false)
  const swipeFiredRef = useRef(false)

  function later(fn: () => void, ms: number) {
    const t = setTimeout(() => {
      timers.current = timers.current.filter((x) => x !== t)
      fn()
    }, ms)
    timers.current.push(t)
  }

  function clearTimers() {
    timers.current.forEach((t) => {
      clearInterval(t)
      clearTimeout(t)
    })
    timers.current = []
  }

  function restart() {
    clearTimers()
    swapLockRef.current = false
    swipeFiredRef.current = false
    feedback("flip")
    setBoard(match3MakeBoard())
    setSelected(null)
    setScore(0)
    setStepsLeft(MATCH3_STEPS)
    setBusy(false)
    setOver(false)
    setClearing(null)
    setChain(0)
    setMsg("")
  }

  /** 连锁结算分步动画：亮出待消 → 下落补齐 → 继续查 */
  function resolveStep(current: Match3Board, currentScore: number, steps: number, chainNo: number) {
    const mask = match3FindMatches(current)
    const count = match3CountMatches(mask)
    if (count === 0) {
      setChain(0)
      setBusy(false)
      swapLockRef.current = false
      if (steps <= 0) {
        setOver(true)
        feedback("win")
        if (currentScore > bestRef.current) {
          bestRef.current = currentScore
          setBest(currentScore)
        }
      } else if (!match3HasMove(current)) {
        setBoard(match3ShuffleBoard(current))
        setMsg("shuffle")
        feedback("flip")
      }
      return
    }
    setChain(chainNo)
    setClearing(mask)
    feedback(chainNo >= 2 ? "win" : "pop")
    later(() => {
      const collapsed = match3Collapse(current, mask)
      const nextScore = currentScore + match3ScoreForClear(count, chainNo)
      setBoard(collapsed)
      setScore(nextScore)
      if (nextScore > bestRef.current) {
        bestRef.current = nextScore
        setBest(nextScore)
      }
      setClearing(null)
      later(() => resolveStep(collapsed, nextScore, steps, chainNo + 1), 170)
    }, 300)
  }

  /** 交换两格（点选与滑动共用）：无三消换回不扣步，有三消扣一步进连锁 */
  function trySwap(a: [number, number], b: [number, number]) {
    if (busy || over || swapLockRef.current) return
    swapLockRef.current = true
    setMsg("")
    const swapped = match3Swap(board, a, b)
    setSelected(null)
    if (match3CountMatches(match3FindMatches(swapped)) === 0) {
      // 无三消：换过去亮一下再换回，不扣步数
      setBusy(true)
      setBoard(swapped)
      feedback("error")
      setMsg("nomatch")
      later(() => {
        setBoard(board)
        setBusy(false)
        swapLockRef.current = false
      }, 260)
      return
    }
    const steps = stepsLeft - 1
    setStepsLeft(steps)
    setBusy(true)
    setBoard(swapped)
    feedback("flip")
    later(() => resolveStep(swapped, score, steps, 1), 180)
  }

  function tap(r: number, c: number) {
    if (busy || over || swapLockRef.current) return
    setMsg("")
    if (!selected) {
      feedback("tap")
      setSelected([r, c])
      return
    }
    const [sr, sc] = selected
    if (sr === r && sc === c) {
      setSelected(null)
      return
    }
    if (Math.abs(sr - r) + Math.abs(sc - c) !== 1) {
      feedback("tap")
      setSelected([r, c])
      return
    }
    trySwap(selected, [r, c])
  }

  // 滑动交换：滑过 20pt 立即交换，一次滑动只交换一次；小位移松手当点选
  function onCellDrag(r: number, c: number, details: any) {
    if (swipeFiredRef.current || busy || over || swapLockRef.current) return
    const t = details.translation
    if (Math.max(Math.abs(t.width), Math.abs(t.height)) < 20) return
    swipeFiredRef.current = true
    const target = match3SwipeTarget(r, c, t.width, t.height)
    if (target) trySwap([r, c], target)
    // 滑出边缘：无效，不扣步、不响
  }

  function onCellDragEnd(r: number, c: number, details: any) {
    const t = details.translation
    if (!swipeFiredRef.current && Math.max(Math.abs(t.width), Math.abs(t.height)) < 12) {
      tap(r, c)
    }
    swipeFiredRef.current = false
  }

  return (
    <Screen pal={pal} title={L("消消乐", "消消樂", "Match-3")} onBack={onBack}>
      <GlassCard pal={pal} padding={14}>
        <HStack alignment="center" spacing={8} frame={{ maxWidth: "infinity" }}>
          <VStack spacing={2} frame={{ width: 96 }}>
            <Text font={13} foregroundStyle={pal.sub} lineLimit={1} frame={{ maxWidth: "infinity" }}>
              {L("分数", "分數", "Score")}
            </Text>
            <Text font={24} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1} frame={{ maxWidth: "infinity" }}>
              {String(score)}
            </Text>
          </VStack>
          <VStack spacing={2} frame={{ width: 96 }}>
            <Text font={13} foregroundStyle={pal.sub} lineLimit={1} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
              {L("剩余步数", "剩餘步數", "Moves Left")}
            </Text>
            <Text
              font={24}
              fontWeight="bold"
              foregroundStyle={stepsLeft <= 5 ? "#FF5C7A" : pal.text}
              lineLimit={1}
              frame={{ maxWidth: "infinity" }}
              multilineTextAlignment="center"
            >
              {String(stepsLeft)}
            </Text>
          </VStack>
          <VStack spacing={2} frame={{ width: 96 }}>
            <Text font={13} foregroundStyle={pal.sub} lineLimit={1} frame={{ maxWidth: "infinity" }} multilineTextAlignment="trailing">
              {L("最高分", "最高分", "Best")}
            </Text>
            <Text font={24} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1} frame={{ maxWidth: "infinity" }} multilineTextAlignment="trailing">
              {String(Math.max(best, score))}
            </Text>
          </VStack>
        </HStack>

        {chain >= 2 ? (
          <Text font={16} fontWeight="bold" foregroundStyle={pal.accent} lineLimit={1} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
            {L(`连锁 ×${chain}！`, `連鎖 ×${chain}！`, `Chain ×${chain}!`)}
          </Text>
        ) : msg === "nomatch" ? (
          <Text font={14} foregroundStyle={pal.sub} lineLimit={1} minScaleFactor={0.75} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
            {L("这样换不能消除，已换回", "這樣換不能消除，已換回", "No match there — swapped back")}
          </Text>
        ) : msg === "shuffle" ? (
          <Text font={14} foregroundStyle={pal.sub} lineLimit={1} minScaleFactor={0.75} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
            {L("没步可走了，棋盘已自动洗牌", "沒步可走了，棋盤已自動洗牌", "No moves left — board shuffled")}
          </Text>
        ) : (
          <Text font={14} foregroundStyle={pal.faint} lineLimit={1} minScaleFactor={0.75} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
            {L("在宝石上滑动交换，也可以点选相邻两颗", "在寶石上滑動交換，也可以點選相鄰兩顆", "Swipe a gem to swap, or tap two neighbours")}
          </Text>
        )}

        {/* GeometryReader 不支持 frame（官方文档）：外层 VStack 定高包裹，否则高度塌 0 重叠 */}
        <VStack frame={{ maxWidth: "infinity", height: 336 }}>
          <GeometryReader>
            {(proxy: any) => {
            const gap = 3
            const cell = Math.min(39, Math.floor((proxy.size.width - gap * (MATCH3_SIZE - 1)) / MATCH3_SIZE))
            const boardPx = cell * MATCH3_SIZE + gap * (MATCH3_SIZE - 1)
            return (
              <VStack frame={{ maxWidth: "infinity", height: 336 }}>
                <ZStack frame={{ width: boardPx, height: boardPx }}>
                  <Canvas
                    frame={{ width: boardPx, height: boardPx }}
                    opaque={false}
                    draw={(ctx: any) => {
                      for (let r = 0; r < MATCH3_SIZE; r++) {
                        for (let c = 0; c < MATCH3_SIZE; c++) {
                          const px = c * (cell + gap)
                          const py = r * (cell + gap)
                          const isSel = !!selected && selected[0] === r && selected[1] === c
                          rr(ctx, px, py, cell, cell, 10)
                          ctx.fillStyle = isSel
                            ? pal.dark
                              ? "rgba(255,154,92,0.35)"
                              : "rgba(240,123,63,0.30)"
                            : pal.dark
                              ? "rgba(255,255,255,0.06)"
                              : "rgba(23,20,31,0.05)"
                          ctx.fill()
                          if (isSel) {
                            ctx.strokeStyle = pal.accent
                            ctx.lineWidth = 2
                            ctx.stroke()
                          }
                          const isClearing = !!clearing && clearing[r][c]
                          drawGem(
                            ctx,
                            px + cell / 2,
                            py + cell / 2,
                            isClearing ? cell * 0.42 : cell * 0.34,
                            board[r][c],
                            isClearing ? 0.45 : 1,
                          )
                        }
                      }
                    }}
                  />
                  <VStack spacing={gap} frame={{ width: boardPx, height: boardPx }}>
                    {Array.from({ length: MATCH3_SIZE }, (_, r) => (
                      <HStack key={r} spacing={gap} frame={{ width: boardPx, height: cell }}>
                        {Array.from({ length: MATCH3_SIZE }, (_, c) => (
                          <VStack
                            key={c}
                            frame={{ width: cell, height: cell }}
                            background={{ style: "rgba(0,0,0,0.001)", shape: { type: "rect", cornerRadius: 10 } }}
                            onDragGesture={{
                              minDistance: 0,
                              onChanged: (details: any) => onCellDrag(r, c, details),
                              onEnded: (details: any) => onCellDragEnd(r, c, details),
                            }}
                          >
                            {/* 子视图必须铺满格子，否则手势区只有透明点大小（华容道真机教训） */}
                            <VStack frame={{ width: cell, height: cell }}>
                              <Text font={10} foregroundStyle="rgba(0,0,0,0)" lineLimit={1}>
                                ·
                              </Text>
                            </VStack>
                          </VStack>
                        ))}
                      </HStack>
                    ))}
                  </VStack>
                </ZStack>
              </VStack>
              )
            }}
          </GeometryReader>
        </VStack>

        {over ? (
          <ResultBanner
            pal={pal}
            text={L("步数用完啦", "步數用完啦", "Out of Moves")}
            sub={L(`本局得分 ${score}`, `本局得分 ${score}`, `Final score ${score}`)}
          />
        ) : null}

        <PrimaryButton
          pal={pal}
          title={over ? L("再来一局", "再來一局", "Play Again") : L("重新开始", "重新開始", "Restart")}
          action={restart}
        />
        <Hint
          pal={pal}
          text={L(
            "操作说明：在宝石上上下左右滑动与相邻宝石交换，凑齐三个以上同色消除；也可以点选相邻两颗。30 步冲高分，连锁倍率翻倍。",
            "操作說明：在寶石上上下左右滑動與相鄰寶石交換，湊齊三個以上同色消除；也可以點選相鄰兩顆。30 步衝高分，連鎖倍率翻倍。",
            "How to play: swipe a gem up, down, left or right to swap with its neighbour and match 3+ of a colour. Tapping two neighbours also works. 30 moves, chains multiply points.",
          )}
        />
      </GlassCard>
    </Screen>
  )
}

// ================================================================ 叠罗汉

export type StackLayer = { x: number; width: number }

export const STACK_BASE_WIDTH = 150
export const STACK_PERFECT_TOLERANCE = 4
export const STACK_PERFECT_BONUS_WIDTH = 4

/** 层配色循环（原创渐变色阶） */
export const STACK_COLORS = [
  "#00B8A9",
  "#2EC5E8",
  "#3E7BFF",
  "#9B5CFF",
  "#FF5C7A",
  "#FF8A3D",
  "#F5C542",
  "#2FBF71",
]

/**
 * 落下结算：移动块与下层重叠部分保留，悬空切掉。
 * 完全错开返回 null（结束）；偏差在容差内算完美对齐（吸附对齐）。
 */
export function stackOverlap(
  base: StackLayer,
  top: StackLayer,
): { layer: StackLayer; perfect: boolean; cut: number } | null {
  const left = Math.max(base.x, top.x)
  const right = Math.min(base.x + base.width, top.x + top.width)
  if (right <= left) return null
  if (Math.abs(top.x - base.x) <= STACK_PERFECT_TOLERANCE) {
    return { layer: { x: base.x, width: base.width }, perfect: true, cut: 0 }
  }
  return { layer: { x: left, width: right - left }, perfect: false, cut: top.width - (right - left) }
}

/** 移动速度（pt/秒）：层数越高越快，上限 280 */
export function stackSpeedForLayers(layers: number): number {
  return Math.min(280, 95 + layers * 9)
}

/** 得分：每层 10 分，完美对齐额外 25 分 */
export function stackScoreFor(layers: number, perfects: number): number {
  return layers * 10 + perfects * 25
}

type StackStatus = "ready" | "playing" | "over"

const STACK_CANVAS_H = 400
const STACK_LAYER_H = 22

export function StackGame({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const baseLayer: StackLayer = { x: 84, width: STACK_BASE_WIDTH }
  const [layers, setLayers] = useState<StackLayer[]>([baseLayer])
  const [movingX, setMovingX] = useState(0)
  const [status, setStatus] = useState<StackStatus>("ready")
  const [perfects, setPerfects] = useState(0)
  const [flashPerfect, setFlashPerfect] = useState(false)
  const [best, setBest] = useSavedState("best.stack", 0)
  const bestRef = useRef(best)
  bestRef.current = best

  const layersRef = useRef(layers)
  layersRef.current = layers
  const statusRef = useRef(status)
  statusRef.current = status
  const perfectsRef = useRef(perfects)
  perfectsRef.current = perfects
  const moveRef = useRef({ x: 0, dir: 1 })
  const widthRef = useRef(318)
  const flashTimer = useRef<any>(null)

  useEffect(
    () => () => {
      if (flashTimer.current) clearTimeout(flashTimer.current)
    },
    [],
  )

  // 移动块往返：30ms 一帧，卸载/暂停自动清理
  useEffect(() => {
    if (status !== "playing") return
    const iv = setInterval(() => {
      const topWidth = layersRef.current[layersRef.current.length - 1].width
      const maxX = Math.max(0, widthRef.current - topWidth)
      const speed = stackSpeedForLayers(layersRef.current.length - 1)
      let x = moveRef.current.x + moveRef.current.dir * speed * 0.03
      if (x >= maxX) {
        x = maxX
        moveRef.current.dir = -1
      } else if (x <= 0) {
        x = 0
        moveRef.current.dir = 1
      }
      moveRef.current.x = x
      setMovingX(x)
    }, 30)
    return () => clearInterval(iv)
  }, [status])

  function start() {
    const base: StackLayer = {
      x: Math.max(0, (widthRef.current - STACK_BASE_WIDTH) / 2),
      width: STACK_BASE_WIDTH,
    }
    layersRef.current = [base]
    setLayers([base])
    perfectsRef.current = 0
    setPerfects(0)
    setFlashPerfect(false)
    moveRef.current = { x: 0, dir: 1 }
    setMovingX(0)
    statusRef.current = "playing"
    setStatus("playing")
    feedback("flip")
  }

  function drop() {
    if (statusRef.current === "ready") {
      start()
      return
    }
    if (statusRef.current !== "playing") return
    const current = layersRef.current
    const top = current[current.length - 1]
    const result = stackOverlap(top, { x: moveRef.current.x, width: top.width })
    if (!result) {
      statusRef.current = "over"
      setStatus("over")
      feedback("boom")
      const placed = current.length - 1
      if (placed > bestRef.current) {
        bestRef.current = placed
        setBest(placed)
      }
      return
    }
    let layer = result.layer
    if (result.perfect) {
      // 完美奖励：宽度微增（不超过基座宽），居中生长
      const grown = Math.min(STACK_BASE_WIDTH, layer.width + STACK_PERFECT_BONUS_WIDTH)
      const grownX = Math.max(0, Math.min(widthRef.current - grown, layer.x - (grown - layer.width) / 2))
      layer = { x: grownX, width: grown }
      perfectsRef.current += 1
      setPerfects(perfectsRef.current)
      setFlashPerfect(true)
      if (flashTimer.current) clearTimeout(flashTimer.current)
      flashTimer.current = setTimeout(() => setFlashPerfect(false), 900)
      feedback("win")
    } else {
      feedback("pop")
    }
    const nextLayers = [...current, layer]
    layersRef.current = nextLayers
    setLayers(nextLayers)
    if (nextLayers.length - 1 > bestRef.current) {
      bestRef.current = nextLayers.length - 1
      setBest(nextLayers.length - 1)
    }
    // 下一块从交替一侧出发
    const fromLeft = nextLayers.length % 2 === 0
    moveRef.current = {
      x: fromLeft ? 0 : Math.max(0, widthRef.current - layer.width),
      dir: fromLeft ? 1 : -1,
    }
    setMovingX(moveRef.current.x)
  }

  const placed = layers.length - 1
  const topWidth = layers[layers.length - 1].width

  return (
    <Screen pal={pal} title={L("叠罗汉", "疊羅漢", "Stack Tower")} onBack={onBack}>
      <GlassCard pal={pal} padding={14}>
        <HStack alignment="center" spacing={8} frame={{ maxWidth: "infinity" }}>
          <VStack spacing={2} frame={{ width: 96 }}>
            <Text font={13} foregroundStyle={pal.sub} lineLimit={1} frame={{ maxWidth: "infinity" }}>
              {L("层数", "層數", "Layers")}
            </Text>
            <Text font={24} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1} frame={{ maxWidth: "infinity" }}>
              {String(placed)}
            </Text>
          </VStack>
          <VStack spacing={2} frame={{ width: 96 }}>
            <Text font={13} foregroundStyle={pal.sub} lineLimit={1} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
              {L("分数", "分數", "Score")}
            </Text>
            <Text font={24} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
              {String(stackScoreFor(placed, perfects))}
            </Text>
          </VStack>
          <VStack spacing={2} frame={{ width: 96 }}>
            <Text font={13} foregroundStyle={pal.sub} lineLimit={1} frame={{ maxWidth: "infinity" }} multilineTextAlignment="trailing">
              {L("最高层数", "最高層數", "Best")}
            </Text>
            <Text font={24} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1} frame={{ maxWidth: "infinity" }} multilineTextAlignment="trailing">
              {String(Math.max(best, placed))}
            </Text>
          </VStack>
        </HStack>

        {flashPerfect ? (
          <Text font={16} fontWeight="bold" foregroundStyle={pal.accent} lineLimit={1} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
            {L("完美对齐！宽度 +4", "完美對齊！寬度 +4", "Perfect! Width +4")}
          </Text>
        ) : (
          <Text font={14} foregroundStyle={pal.faint} lineLimit={1} minScaleFactor={0.75} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
            {status === "ready"
              ? L("方块会左右移动，点画面让它落下", "方塊會左右移動，點畫面讓它落下", "The block slides side to side — tap to drop it")
              : L(`完美对齐 ${perfects} 次`, `完美對齊 ${perfects} 次`, `Perfect drops: ${perfects}`)}
          </Text>
        )}

        {/* GeometryReader 不支持 frame（官方文档）：外层 VStack 定高包裹，否则高度塌 0 重叠 */}
        <VStack frame={{ maxWidth: "infinity", height: STACK_CANVAS_H }}>
          <GeometryReader>
            {(proxy: any) => {
              const w = Math.floor(proxy.size.width)
              if (w > 0) widthRef.current = w
              return (
              <VStack
                frame={{ maxWidth: "infinity", height: STACK_CANVAS_H }}
                overlay={<HitLayer radius={18} action={drop} width={w} height={STACK_CANVAS_H} />}
              >
                <Canvas
                  frame={{ width: w, height: STACK_CANVAS_H }}
                  opaque={false}
                  draw={(ctx: any) => {
                    // 画布底
                    rr(ctx, 0, 0, w, STACK_CANVAS_H, 18)
                    ctx.fillStyle = pal.dark ? "rgba(255,255,255,0.05)" : "rgba(23,20,31,0.05)"
                    ctx.fill()
                    const bottomY = STACK_CANVAS_H - 26
                    // ready 态基座按实际画布宽居中显示（初始 state 的 x 是按 318 估的，宽屏会偏左）
                    const displayLayers =
                      status === "ready"
                        ? [{ x: Math.max(0, (w - STACK_BASE_WIDTH) / 2), width: STACK_BASE_WIDTH }]
                        : layers
                    // 相机：只画最近的层，塔顶始终可见
                    const offset = Math.max(0, displayLayers.length - 11)
                    const layerY = (index: number) => bottomY - (index - offset + 1) * STACK_LAYER_H
                    // 地面线
                    ctx.beginPath()
                    ctx.moveTo(10, bottomY + 4)
                    ctx.lineTo(w - 10, bottomY + 4)
                    ctx.strokeStyle = pal.cardStroke
                    ctx.lineWidth = 2
                    ctx.stroke()
                    // 已叠的层（第 0 层是基座）
                    for (let i = offset; i < displayLayers.length; i++) {
                      const layer = displayLayers[i]
                      const y = layerY(i)
                      rr(ctx, layer.x, y + 1, layer.width, STACK_LAYER_H - 2, 5)
                      ctx.fillStyle = i === 0 ? (pal.dark ? "#4A4A55" : "#8A8A93") : STACK_COLORS[(i - 1) % STACK_COLORS.length]
                      ctx.fill()
                      rr(ctx, layer.x + 3, y + 3, Math.max(0, layer.width - 6), 5, 2)
                      ctx.fillStyle = "rgba(255,255,255,0.30)"
                      ctx.fill()
                    }
                    // 移动块 + 对齐辅助虚线
                    if (status !== "over") {
                      const top = displayLayers[displayLayers.length - 1]
                      const my = layerY(displayLayers.length)
                      ctx.strokeStyle = pal.dark ? "rgba(255,255,255,0.30)" : "rgba(23,20,31,0.25)"
                      ctx.lineWidth = 1.5
                      // 手画虚线（setLineDash 未在小决定真机验证过，不用）
                      for (const gx of [top.x, top.x + top.width]) {
                        for (let dy = my; dy < my + STACK_LAYER_H; dy += 9) {
                          ctx.beginPath()
                          ctx.moveTo(gx, dy)
                          ctx.lineTo(gx, Math.min(dy + 4, my + STACK_LAYER_H))
                          ctx.stroke()
                        }
                      }
                      rr(ctx, movingX, my + 1, topWidth, STACK_LAYER_H - 2, 5)
                      ctx.fillStyle = STACK_COLORS[placed % STACK_COLORS.length]
                      ctx.fill()
                      rr(ctx, movingX + 3, my + 3, Math.max(0, topWidth - 6), 5, 2)
                      ctx.fillStyle = "rgba(255,255,255,0.35)"
                      ctx.fill()
                    }
                  }}
                />
              </VStack>
              )
            }}
          </GeometryReader>
        </VStack>

        {status === "over" ? (
          <ResultBanner
            pal={pal}
            text={L("塔倒啦", "塔倒啦", "Tower Down")}
            sub={L(
              `叠了 ${placed} 层 · 得分 ${stackScoreFor(placed, perfects)}`,
              `疊了 ${placed} 層 · 得分 ${stackScoreFor(placed, perfects)}`,
              `${placed} layers · Score ${stackScoreFor(placed, perfects)}`,
            )}
          />
        ) : null}

        <PrimaryButton
          pal={pal}
          title={
            status === "ready"
              ? L("开始叠", "開始疊", "Start Stacking")
              : status === "over"
                ? L("再来一局", "再來一局", "Play Again")
                : L("重新开始", "重新開始", "Restart")
          }
          action={start}
        />
        <Hint
          pal={pal}
          text={L(
            "点画面落下方块：悬空部分会被切掉，完全错开就结束。越叠越快，完美对齐能把宽度补回来。",
            "點畫面落下方塊：懸空部分會被切掉，完全錯開就結束。越疊越快，完美對齊能把寬度補回來。",
            "Tap to drop. Overhang gets trimmed, a total miss ends the run. It speeds up as you climb; perfect drops restore width.",
          )}
        />
      </GlassCard>
    </Screen>
  )
}
