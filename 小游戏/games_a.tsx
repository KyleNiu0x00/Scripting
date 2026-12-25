/**
 * games_a.tsx — 小游戏组 A
 * 扫雷（小决定留档改造：三档难度 + 计时 + 最快纪录）/ 2048 / 贪吃蛇
 * 全部文案三语（简体 / 繁體 / English），图形均为视图/Canvas 原创绘制，无网络无素材。
 * 纯逻辑函数（布雷、展开、2048 合并、贪吃蛇步进）单独导出供集成测试。
 */

import { Canvas, GeometryReader, HStack, Image, Spacer, Text, VStack, useEffect, useRef, useState } from "scripting"
import { ToolProps, makeL, useSavedState } from "./theme"
import { Chip, GlassCard, Hint, HitLayer, PrimaryButton, ResultBanner, Screen } from "./ui"

type Props = ToolProps & { onBack: () => void }

function shuffleArr<T>(arr: T[], rand: () => number = Math.random): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    const t = a[i]
    a[i] = a[j]
    a[j] = t
  }
  return a
}

function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return m > 0 ? `${m}:${s < 10 ? "0" : ""}${s}` : `${s}s`
}

// ============================================================
// 扫雷
// ============================================================

export type MineCell = { mine: boolean; open: boolean; flag: boolean; near: number }
export type MineLevel = "easy" | "mid" | "hard"

export const MINE_LEVELS: Record<MineLevel, { rows: number; cols: number; mines: number }> = {
  easy: { rows: 9, cols: 9, mines: 10 },
  mid: { rows: 12, cols: 12, mines: 24 },
  hard: { rows: 18, cols: 14, mines: 40 },
}

/** 按首点布雷：首点及周围 8 格保证无雷，返回带 near 计数的棋盘 */
export function makeMineBoard(
  rows: number,
  cols: number,
  mines: number,
  safeIndex: number,
  rand: () => number = Math.random,
): MineCell[] {
  const total = rows * cols
  const safe = new Set<number>([safeIndex])
  const sr = Math.floor(safeIndex / cols)
  const sc = safeIndex % cols
  for (let dr = -1; dr <= 1; dr++)
    for (let dc = -1; dc <= 1; dc++) {
      const r = sr + dr
      const c = sc + dc
      if (r >= 0 && r < rows && c >= 0 && c < cols) safe.add(r * cols + c)
    }
  const spots = shuffleArr(
    Array.from({ length: total }, (_, i) => i).filter((i) => !safe.has(i)),
    rand,
  )
  const mineSet = new Set(spots.slice(0, Math.min(mines, spots.length)))
  const board: MineCell[] = Array.from({ length: total }, (_, i) => ({
    mine: mineSet.has(i),
    open: false,
    flag: false,
    near: 0,
  }))
  for (let i = 0; i < total; i++) {
    const r = Math.floor(i / cols)
    const c = i % cols
    let near = 0
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue
        const rr = r + dr
        const cc = c + dc
        if (rr >= 0 && rr < rows && cc >= 0 && cc < cols && board[rr * cols + cc].mine) near++
      }
    board[i].near = near
  }
  return board
}

/** 打开一格（near=0 时洪泛展开），返回新棋盘；踩雷由调用方先判断 cell.mine */
export function openMineCell(board: MineCell[], rows: number, cols: number, index: number): MineCell[] {
  const next = board.map((c) => ({ ...c }))
  const stack = [index]
  while (stack.length) {
    const i = stack.pop() as number
    const cell = next[i]
    if (!cell || cell.open || cell.flag) continue
    cell.open = true
    if (cell.mine || cell.near > 0) continue
    const r = Math.floor(i / cols)
    const c = i % cols
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr
        const cc = c + dc
        if (rr >= 0 && rr < rows && cc >= 0 && cc < cols) stack.push(rr * cols + cc)
      }
  }
  return next
}

/**
 * 长按/插旗模式切换旗子（纯函数）：未开格插/拔旗返回新棋盘；
 * 已开格、越界、胜负已定（status 非 playing）返回 null 表示无效。
 */
export function toggleMineFlag(
  board: MineCell[],
  index: number,
  status: "playing" | "won" | "lost",
): MineCell[] | null {
  if (status !== "playing") return null
  const cell = board[index]
  if (!cell || cell.open) return null
  return board.map((c, i) => (i === index ? { ...c, flag: !c.flag } : c))
}

/** 胜利判定：所有非雷格都已打开 */
export function isMineWin(board: MineCell[], mines: number): boolean {
  return board.filter((c) => c.open && !c.mine).length >= board.length - mines
}

const MINE_NUM_COLORS = ["", "#5B8CFF", "#2FBF9B", "#FF5C5C", "#9B5CFF", "#FF9A3D", "#00B8A9", "#FF7AC3", "#8A8A93"]
// 各档格子上限（430pt 屏宽时正好顶格；窄屏由 GeometryReader 按可用宽缩小）
const MINE_CELL_CAP: Record<MineLevel, number> = { easy: 36, mid: 28, hard: 24 }

export function MinesGame({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [level, setLevel] = useState<MineLevel>("easy")
  const cfg = MINE_LEVELS[level]
  const emptyBoard = (): MineCell[] =>
    Array.from({ length: cfg.rows * cfg.cols }, () => ({ mine: false, open: false, flag: false, near: 0 }))
  const [board, setBoard] = useState<MineCell[]>(() => emptyBoard())
  const [started, setStarted] = useState(false)
  const [mode, setMode] = useState<"dig" | "flag">("dig")
  const [status, setStatus] = useState<"playing" | "won" | "lost">("playing")
  const [boomIndex, setBoomIndex] = useState(-1)
  const [seconds, setSeconds] = useState(0)
  const [newRecord, setNewRecord] = useState(false)
  const startAtRef = useRef(0)
  // 连点锁：state 更新未渲染前，第二次点击的闭包还是旧 status/started，
  // 可能穿透到胜负后继续操作或重复布雷；用 ref 同步拦截
  const statusRef = useRef<"playing" | "won" | "lost">("playing")
  const startedRef = useRef(false)
  // 棋盘/模式镜像 ref：长按与点按连发快于重渲染时不吃旧闭包
  const boardRef = useRef<MineCell[]>(board)
  const modeRef = useRef<"dig" | "flag">("dig")
  // 长按插旗后松手可能紧跟一次 tap，用时间戳抑制，避免刚插旗就被挖开
  const longPressRef = useRef<{ index: number; at: number }>({ index: -1, at: 0 })
  const [bestEasy, setBestEasy] = useSavedState("best.mines.easy", 0)
  const [bestMid, setBestMid] = useSavedState("best.mines.mid", 0)
  const [bestHard, setBestHard] = useSavedState("best.mines.hard", 0)
  const best = level === "easy" ? bestEasy : level === "mid" ? bestMid : bestHard
  const setBest = level === "easy" ? setBestEasy : level === "mid" ? setBestMid : setBestHard

  // 计时：首挖后启动，胜负或卸载即清理
  useEffect(() => {
    if (!started || status !== "playing") return
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [started, status])

  const flags = board.filter((c) => c.flag).length
  const remaining = cfg.mines - flags

  function restart(nextLevel: MineLevel = level) {
    const c = MINE_LEVELS[nextLevel]
    setLevel(nextLevel)
    const fresh = Array.from({ length: c.rows * c.cols }, () => ({ mine: false, open: false, flag: false, near: 0 }))
    boardRef.current = fresh
    modeRef.current = "dig"
    longPressRef.current = { index: -1, at: 0 }
    setBoard(fresh)
    setStarted(false)
    startedRef.current = false
    statusRef.current = "playing"
    setMode("dig")
    setStatus("playing")
    setBoomIndex(-1)
    setSeconds(0)
    setNewRecord(false)
    feedback("tap")
  }

  function applyBoard(next: MineCell[]) {
    boardRef.current = next
    setBoard(next)
  }

  /** 长按格子插旗/拔旗（Kyle 手势化）：与插旗模式点按同一逻辑 */
  function longPressCell(index: number) {
    const next = toggleMineFlag(boardRef.current, index, statusRef.current)
    if (!next) return
    longPressRef.current = { index, at: Date.now() }
    applyBoard(next)
    feedback("tap")
  }

  function tapCell(index: number) {
    if (statusRef.current !== "playing") return
    // 长按刚插完旗，松手紧跟的 tap 不能把这格挖开
    if (longPressRef.current.index === index && Date.now() - longPressRef.current.at < 600) return
    const cur = boardRef.current
    const cell = cur[index]
    if (!cell || cell.open) return
    if (modeRef.current === "flag") {
      const next = toggleMineFlag(cur, index, statusRef.current)
      if (next) {
        applyBoard(next)
        feedback("tap")
      }
      return
    }
    if (cell.flag) return
    let base = cur
    if (!startedRef.current) {
      base = makeMineBoard(cfg.rows, cfg.cols, cfg.mines, index).map((c, i) => ({
        ...c,
        flag: cur[i].flag && i !== index,
      }))
      setStarted(true)
      startedRef.current = true
      startAtRef.current = Date.now()
    }
    if (base[index].mine) {
      applyBoard(base.map((c) => (c.mine ? { ...c, open: true, flag: false } : c)))
      setBoomIndex(index)
      statusRef.current = "lost"
      setStatus("lost")
      feedback("boom")
      return
    }
    const next = openMineCell(base, cfg.rows, cfg.cols, index)
    if (isMineWin(next, cfg.mines)) {
      applyBoard(next.map((c) => (c.mine ? { ...c, flag: true } : c)))
      statusRef.current = "won"
      setStatus("won")
      const elapsed = Math.max(1, Math.round((Date.now() - startAtRef.current) / 1000))
      setSeconds(elapsed)
      if (best === 0 || elapsed < best) {
        setBest(elapsed)
        setNewRecord(true)
      }
      feedback("win")
    } else {
      applyBoard(next)
      feedback("tap")
    }
  }

  const spacing = level === "easy" ? 3 : 2
  const cap = MINE_CELL_CAP[level]
  const boardFrameH = cfg.rows * (cap + spacing) - spacing

  return (
    <Screen pal={pal} title={L("扫雷", "掃雷", "Minesweeper")} onBack={onBack}>
      <GlassCard pal={pal} padding={12}>
        <HStack spacing={8} alignment="center" frame={{ maxWidth: "infinity" }}>
          <Chip pal={pal} title={L("初级", "初級", "Easy")} selected={level === "easy"} action={() => level !== "easy" && restart("easy")} />
          <Chip pal={pal} title={L("中级", "中級", "Medium")} selected={level === "mid"} action={() => level !== "mid" && restart("mid")} />
          <Chip pal={pal} title={L("高级", "高級", "Hard")} selected={level === "hard"} action={() => level !== "hard" && restart("hard")} />
          <Spacer />
          <Text font={13} fontWeight="semibold" foregroundStyle={pal.sub} lineLimit={1}>
            {`${cfg.rows}×${cfg.cols} · ${cfg.mines}`}
          </Text>
        </HStack>
        <HStack spacing={8} alignment="center" frame={{ maxWidth: "infinity" }} padding={{ horizontal: 2 }}>
          <HStack spacing={5} alignment="center">
            <Image systemName="flag.fill" font={14} foregroundStyle="#FF5C5C" />
            <Text font={16} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1} minScaleFactor={0.7}>
              {String(remaining)}
            </Text>
          </HStack>
          <HStack spacing={5} alignment="center">
            <Image systemName="timer" font={14} foregroundStyle={pal.sub} />
            <Text font={16} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1} minScaleFactor={0.7}>
              {fmtTime(seconds)}
            </Text>
          </HStack>
          {best > 0 ? (
            <Text font={13} fontWeight="semibold" foregroundStyle={pal.sub} lineLimit={1} minScaleFactor={0.7}>
              {L(`最快 ${fmtTime(best)}`, `最快 ${fmtTime(best)}`, `Best ${fmtTime(best)}`)}
            </Text>
          ) : null}
          <Spacer />
          <Chip pal={pal} title={L("挖掘", "挖掘", "Dig")} selected={mode === "dig"} action={() => { modeRef.current = "dig"; setMode("dig") }} />
          <Chip pal={pal} title={L("插旗", "插旗", "Flag")} selected={mode === "flag"} action={() => { modeRef.current = "flag"; setMode("flag") }} />
        </HStack>
        <VStack frame={{ maxWidth: "infinity", height: boardFrameH }}>
          <GeometryReader>
          {(proxy) => {
            const cellSize = Math.max(
              12,
              Math.min(cap, Math.floor((proxy.size.width - (cfg.cols - 1) * spacing) / cfg.cols)),
            )
            const radius = Math.max(4, Math.floor(cellSize / 4))
            return (
              <VStack spacing={spacing} alignment="center" frame={{ maxWidth: "infinity", height: boardFrameH }}>
                {Array.from({ length: cfg.rows }, (_, r) => (
                  <HStack key={r} spacing={spacing}>
                    {Array.from({ length: cfg.cols }, (_, c) => {
                      const index = r * cfg.cols + c
                      const cell = board[index]
                      const isBoom = index === boomIndex
                      const wrongFlag = status === "lost" && cell.flag && !cell.mine
                      const label = wrongFlag
                        ? "✕"
                        : cell.flag
                          ? "⚑"
                          : !cell.open
                            ? ""
                            : cell.mine
                              ? "✹"
                              : cell.near > 0
                                ? String(cell.near)
                                : ""
                      const bg = isBoom
                        ? "#FF3B30"
                        : cell.open
                          ? pal.dark
                            ? "rgba(255,255,255,0.03)"
                            : "rgba(23,20,31,0.05)"
                          : pal.chip
                      const fg =
                        cell.flag || wrongFlag
                          ? "#FF5C5C"
                          : cell.mine
                            ? isBoom
                              ? "#FFFFFF"
                              : pal.text
                            : MINE_NUM_COLORS[cell.near] || pal.text
                      return (
                        <VStack
                          key={index}
                          frame={{ width: cellSize, height: cellSize }}
                          background={{ style: bg, shape: { type: "rect", cornerRadius: radius } }}
                          overlay={
                            // 整面手势层：点按挖掘/插旗，长按 350ms 插旗/拔旗；定死宽高铺满整格
                            <VStack
                              frame={{ width: cellSize, height: cellSize }}
                              background={{ style: "rgba(0,0,0,0.001)", shape: { type: "rect", cornerRadius: radius } }}
                              onTapGesture={() => tapCell(index)}
                              onLongPressGesture={{ minDuration: 350, perform: () => longPressCell(index) }}
                            >
                              <Text font={1} foregroundStyle="rgba(0,0,0,0)" lineLimit={1} frame={{ width: cellSize, height: cellSize }}>
                                ·
                              </Text>
                            </VStack>
                          }
                        >
                          {/* 子内容必须铺满整格：overlay 点击层只撑到子内容大小（华容道真机实测只有文字能点） */}
                          <Text
                            font={Math.max(11, Math.floor(cellSize * 0.55))}
                            fontWeight="bold"
                            foregroundStyle={label ? fg : "rgba(0,0,0,0)"}
                            lineLimit={1}
                            multilineTextAlignment="center"
                            frame={{ width: cellSize, height: cellSize }}
                          >
                            {label || "·"}
                          </Text>
                        </VStack>
                      )
                    })}
                  </HStack>
                ))}
              </VStack>
            )
          }}
          </GeometryReader>
        </VStack>
        <ResultBanner
          pal={pal}
          text={
            status === "won"
              ? L("扫雷成功！", "掃雷成功！", "You cleared the field!")
              : status === "lost"
                ? L("踩到雷了", "踩到雷了", "Boom — that was a mine")
                : ""
          }
          sub={
            status === "won"
              ? newRecord
                ? L(
                    `用时 ${fmtTime(Math.max(1, seconds))}，新纪录！`,
                    `用時 ${fmtTime(Math.max(1, seconds))}，新紀錄！`,
                    `${fmtTime(Math.max(1, seconds))} — new record!`,
                  )
                : L(
                    `用时 ${fmtTime(Math.max(1, seconds))}，${cfg.mines} 颗雷一颗没碰`,
                    `用時 ${fmtTime(Math.max(1, seconds))}，${cfg.mines} 顆雷一顆沒碰`,
                    `${fmtTime(Math.max(1, seconds))}, all ${cfg.mines} mines avoided`,
                  )
              : status === "lost"
                ? L("雷的位置都亮出来了，再来一局", "雷的位置都亮出來了，再來一局", "All mines are revealed. Try again.")
                : undefined
          }
        />
        <PrimaryButton pal={pal} title={L("重新开始", "重新開始", "Restart")} action={() => restart()} />
      </GlassCard>
      <Hint
        pal={pal}
        text={L(
          "操作说明：点按挖掘，长按格子插旗/拔旗（也可切到「插旗」点按）。第一次点开一定安全，数字是周围 8 格里的雷数。初级 9×9/10 雷，中级 12×12/24 雷，高级 18×14/40 雷。",
          "操作說明：點按挖掘，長按格子插旗/拔旗（也可切到「插旗」點按）。第一次點開一定安全，數字是周圍 8 格裡的雷數。初級 9×9/10 雷，中級 12×12/24 雷，高級 18×14/40 雷。",
          "How to play: tap to dig, long-press a cell to flag/unflag (or switch to Flag and tap). Your first tap is always safe; numbers count neighboring mines. Easy 9×9/10, Medium 12×12/24, Hard 18×14/40.",
        )}
      />
    </Screen>
  )
}

// ============================================================
// 2048
// ============================================================

export type Dir2048 = "up" | "down" | "left" | "right"

/** 滑动位移判方向（纯函数）：主轴决定方向，未过阈值返回 null */
export function swipeDir2048(dx: number, dy: number, threshold = 24): Dir2048 | null {
  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  if (Math.max(ax, ay) < threshold) return null
  return ax > ay ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up"
}

/** 单行向左滑动合并：去零、相邻相等合并一次、补零。返回新行与合并得分 */
export function slideLine2048(line: number[]): { line: number[]; gained: number } {
  const vals = line.filter((v) => v !== 0)
  const out: number[] = []
  let gained = 0
  for (let i = 0; i < vals.length; i++) {
    if (i + 1 < vals.length && vals[i] === vals[i + 1]) {
      out.push(vals[i] * 2)
      gained += vals[i] * 2
      i++
    } else {
      out.push(vals[i])
    }
  }
  while (out.length < line.length) out.push(0)
  return { line: out, gained }
}

/** 4x4 棋盘（16 格一维）向某方向移动，返回新棋盘/得分/是否发生移动 */
export function move2048(board: number[], dir: Dir2048): { board: number[]; gained: number; moved: boolean } {
  const next = new Array(16).fill(0)
  let gained = 0
  for (let i = 0; i < 4; i++) {
    // 取出第 i 行/列，按移动方向排成「靠前」顺序
    const idx: number[] = []
    for (let j = 0; j < 4; j++) {
      if (dir === "left") idx.push(i * 4 + j)
      else if (dir === "right") idx.push(i * 4 + (3 - j))
      else if (dir === "up") idx.push(j * 4 + i)
      else idx.push((3 - j) * 4 + i)
    }
    const res = slideLine2048(idx.map((k) => board[k]))
    gained += res.gained
    idx.forEach((k, j) => {
      next[k] = res.line[j]
    })
  }
  const moved = next.some((v, i) => v !== board[i])
  return { board: next, gained, moved }
}

export function emptyCells2048(board: number[]): number[] {
  return board.map((v, i) => (v === 0 ? i : -1)).filter((i) => i >= 0)
}

/** 在随机空格生成 2（90%）或 4（10%）；无空格返回原棋盘 */
export function spawnTile2048(board: number[], rand: () => number = Math.random): number[] {
  const empties = emptyCells2048(board)
  if (!empties.length) return board
  const next = [...board]
  next[empties[Math.floor(rand() * empties.length)]] = rand() < 0.9 ? 2 : 4
  return next
}

/** 是否还有路可走：有空格或相邻相等 */
export function canMove2048(board: number[]): boolean {
  if (emptyCells2048(board).length) return true
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 4; c++) {
      const v = board[r * 4 + c]
      if (c + 1 < 4 && board[r * 4 + c + 1] === v) return true
      if (r + 1 < 4 && board[(r + 1) * 4 + c] === v) return true
    }
  return false
}

export function hasTile2048(board: number[], target = 2048): boolean {
  return board.some((v) => v >= target)
}

function freshBoard2048(): number[] {
  return spawnTile2048(spawnTile2048(new Array(16).fill(0)))
}

const TILE_COLORS: Record<number, [string, string]> = {
  2: ["#EDE4DA", "#776E65"],
  4: ["#EDE0C8", "#776E65"],
  8: ["#F2B179", "#FFFFFF"],
  16: ["#F59563", "#FFFFFF"],
  32: ["#F67C5F", "#FFFFFF"],
  64: ["#F65E3B", "#FFFFFF"],
  128: ["#EDCF72", "#FFFFFF"],
  256: ["#EDCC61", "#FFFFFF"],
  512: ["#EDC850", "#FFFFFF"],
  1024: ["#EDC53F", "#FFFFFF"],
  2048: ["#EDC22E", "#FFFFFF"],
}

export function G2048Game({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [board, setBoard] = useState<number[]>(() => freshBoard2048())
  const [score, setScore] = useState(0)
  const [best, setBest] = useSavedState("best.g2048", 0)
  const [prev, setPrev] = useState<{ board: number[]; score: number } | null>(null)
  const [reached, setReached] = useState(false)
  const over = !canMove2048(board)
  // 手势连滑快于重渲染，board/score/reached 走 ref 同步判定，防丢步/串盘
  const boardRef = useRef(board)
  const scoreRef = useRef(score)
  const reachedRef = useRef(reached)
  const swipeFiredRef = useRef(false)

  function restart() {
    const fresh = freshBoard2048()
    boardRef.current = fresh
    scoreRef.current = 0
    reachedRef.current = false
    setBoard(fresh)
    setScore(0)
    setPrev(null)
    setReached(false)
    feedback("tap")
  }

  function move(dir: Dir2048) {
    const cur = boardRef.current
    if (!canMove2048(cur)) {
      feedback("error")
      return
    }
    const res = move2048(cur, dir)
    if (!res.moved) {
      feedback("error")
      return
    }
    const next = spawnTile2048(res.board)
    const nextScore = scoreRef.current + res.gained
    setPrev({ board: cur, score: scoreRef.current })
    boardRef.current = next
    scoreRef.current = nextScore
    setBoard(next)
    setScore(nextScore)
    if (nextScore > best) setBest(nextScore)
    if (!reachedRef.current && hasTile2048(next)) {
      reachedRef.current = true
      setReached(true)
      feedback("win")
    } else if (!canMove2048(next)) {
      feedback("boom")
    } else {
      feedback(res.gained > 0 ? "pop" : "tap")
    }
  }

  function undo() {
    if (!prev) {
      feedback("error")
      return
    }
    boardRef.current = prev.board
    scoreRef.current = prev.score
    reachedRef.current = hasTile2048(prev.board)
    setBoard(prev.board)
    setScore(prev.score)
    setReached(reachedRef.current)
    setPrev(null)
    feedback("tap")
  }

  const spacing = 8
  const cap = 84
  const boardFrameH = 4 * (cap + spacing) - spacing

  const scoreBox = (label: string, value: number) => (
    <VStack
      spacing={2}
      frame={{ width: 92, height: 56 }}
      background={{ style: pal.chip, shape: { type: "rect", cornerRadius: 16 } }}
    >
      <Text font={12} fontWeight="semibold" foregroundStyle={pal.sub} lineLimit={1}>
        {label}
      </Text>
      <Text font={20} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1} minScaleFactor={0.6}>
        {String(value)}
      </Text>
    </VStack>
  )

  // 手势操作（Kyle 指定）：棋盘上滑动，滑过 24pt 立即走一步，一次滑动只走一步
  const swipe = (details: any) => {
    if (swipeFiredRef.current) return
    const dir = swipeDir2048(details.translation.width, details.translation.height)
    if (!dir) return
    swipeFiredRef.current = true
    move(dir)
  }

  return (
    <Screen pal={pal} title="2048" onBack={onBack}>
      <GlassCard pal={pal} padding={12}>
        <HStack spacing={10} alignment="center" frame={{ maxWidth: "infinity" }}>
          {scoreBox(L("分数", "分數", "Score"), score)}
          {scoreBox(L("最高分", "最高分", "Best"), Math.max(best, score))}
          <Spacer />
          <Chip pal={pal} title={L("撤销", "撤銷", "Undo")} selected={!!prev} action={undo} />
        </HStack>
        <VStack frame={{ maxWidth: "infinity", height: boardFrameH }} onDragGesture={{ minDistance: 12, onChanged: swipe, onEnded: () => { swipeFiredRef.current = false } }}>
          <GeometryReader>
          {(proxy) => {
            const cellSize = Math.max(40, Math.min(cap, Math.floor((proxy.size.width - 3 * spacing) / 4)))
            return (
              <VStack spacing={spacing} alignment="center" frame={{ maxWidth: "infinity", height: boardFrameH }}>
                {[0, 1, 2, 3].map((r) => (
                  <HStack key={r} spacing={spacing}>
                    {[0, 1, 2, 3].map((c) => {
                      const v = board[r * 4 + c]
                      const colors = TILE_COLORS[v] || ["#3C3A32", "#FFFFFF"]
                      const bg = v === 0 ? (pal.dark ? "rgba(255,255,255,0.06)" : "rgba(23,20,31,0.06)") : colors[0]
                      return (
                        <VStack
                          key={c}
                          frame={{ width: cellSize, height: cellSize }}
                          background={{ style: bg, shape: { type: "rect", cornerRadius: 14 } }}
                        >
                          <Text
                            font={v >= 1024 ? 24 : v >= 128 ? 28 : 32}
                            fontWeight="bold"
                            foregroundStyle={colors[1]}
                            lineLimit={1}
                            minScaleFactor={0.6}
                          >
                            {v === 0 ? "" : String(v)}
                          </Text>
                        </VStack>
                      )
                    })}
                  </HStack>
                ))}
              </VStack>
            )
          }}
          </GeometryReader>
        </VStack>
        <ResultBanner
          pal={pal}
          text={
            over
              ? L("无路可走了", "無路可走了", "No moves left")
              : reached
                ? L("达成 2048！", "達成 2048！", "You made 2048!")
                : ""
          }
          sub={
            over
              ? L(
                  `本局 ${score} 分，最高 ${Math.max(best, score)} 分`,
                  `本局 ${score} 分，最高 ${Math.max(best, score)} 分`,
                  `Score ${score}, best ${Math.max(best, score)}`,
                )
              : reached
                ? L("可以继续冲 4096，或重新开始", "可以繼續衝 4096，或重新開始", "Keep going for 4096, or restart")
                : undefined
          }
        />
        <PrimaryButton pal={pal} title={L("重新开始", "重新開始", "Restart")} action={restart} />
      </GlassCard>
      <Hint
        pal={pal}
        text={L(
          "操作说明：在棋盘上上下左右滑动，全部方块朝滑动方向移动，相同数字相撞合并翻倍；每步随机生成一个 2 或 4。撤销只能退一步。",
          "操作說明：在棋盤上上下左右滑動，全部方塊朝滑動方向移動，相同數字相撞合併翻倍；每步隨機生成一個 2 或 4。撤銷只能退一步。",
          "How to play: swipe up, down, left or right on the board to slide all tiles; equal numbers merge and double. A 2 or 4 spawns each move. Undo goes back one step.",
        )}
      />
    </Screen>
  )
}

// ============================================================
// 贪吃蛇
// ============================================================

export type SnakePoint = { x: number; y: number }
export type SnakeDir = "up" | "down" | "left" | "right"

export const SNAKE_SIZE = 17

const SNAKE_DELTAS: Record<SnakeDir, SnakePoint> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
}

/** 滑动位移判转向（纯函数）：主轴决定方向，未过阈值返回 null */
export function snakeSwipeDir(dx: number, dy: number, threshold = 24): SnakeDir | null {
  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  if (Math.max(ax, ay) < threshold) return null
  return ax > ay ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up"
}

export function isOppositeDir(a: SnakeDir, b: SnakeDir): boolean {
  return (
    (a === "up" && b === "down") ||
    (a === "down" && b === "up") ||
    (a === "left" && b === "right") ||
    (a === "right" && b === "left")
  )
}

/** 在蛇身之外的空格随机生成食物；棋盘满返回 null */
export function randomFood(snake: SnakePoint[], size: number, rand: () => number = Math.random): SnakePoint | null {
  const taken = new Set(snake.map((p) => p.y * size + p.x))
  const free: number[] = []
  for (let i = 0; i < size * size; i++) if (!taken.has(i)) free.push(i)
  if (!free.length) return null
  const pick = free[Math.floor(rand() * free.length)]
  return { x: pick % size, y: Math.floor(pick / size) }
}

/**
 * 蛇前进一步（纯函数）：撞墙/撞身 dead=true 且蛇不变；
 * 吃到食物 ate=true 且不去尾；追尾尖（尾巴即将让出的格子）不算撞身。
 */
export function stepSnake(
  snake: SnakePoint[],
  dir: SnakeDir,
  food: SnakePoint | null,
  size: number,
): { snake: SnakePoint[]; ate: boolean; dead: boolean } {
  const head = snake[0]
  const d = SNAKE_DELTAS[dir]
  const nextHead = { x: head.x + d.x, y: head.y + d.y }
  if (nextHead.x < 0 || nextHead.x >= size || nextHead.y < 0 || nextHead.y >= size) {
    return { snake, ate: false, dead: true }
  }
  const ate = !!food && nextHead.x === food.x && nextHead.y === food.y
  const bodyToCheck = ate ? snake : snake.slice(0, -1)
  if (bodyToCheck.some((p) => p.x === nextHead.x && p.y === nextHead.y)) {
    return { snake, ate: false, dead: true }
  }
  return { snake: [nextHead, ...(ate ? snake : snake.slice(0, -1))], ate, dead: false }
}

function initialSnake(): SnakePoint[] {
  const mid = Math.floor(SNAKE_SIZE / 2)
  return [
    { x: mid, y: mid },
    { x: mid - 1, y: mid },
    { x: mid - 2, y: mid },
  ]
}

export function SnakeGame({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [status, setStatus] = useState<"idle" | "playing" | "paused" | "over" | "won">("idle")
  const [score, setScore] = useState(0)
  const [best, setBest] = useSavedState("best.snake", 0)
  const [, setTick] = useState(0)
  const snakeRef = useRef<SnakePoint[]>(initialSnake())
  const foodRef = useRef<SnakePoint | null>(randomFood(snakeRef.current, SNAKE_SIZE))
  const dirRef = useRef<SnakeDir>("right")
  const nextDirRef = useRef<SnakeDir>("right")
  const scoreRef = useRef(0)
  // interval 闭包不随 best/feedback 变化重建，用 ref 读最新值：
  // 否则破纪录后每次吃食都重复写存档、音效开关也可能是旧的
  const bestRef = useRef(best)
  bestRef.current = Math.max(bestRef.current, best)
  const feedbackRef = useRef(feedback)
  feedbackRef.current = feedback

  const foods = Math.floor(score / 10)
  const intervalMs = Math.max(90, 220 - foods * 6)

  // 游戏循环：playing 时按速度步进，暂停/结束/卸载自动清理
  useEffect(() => {
    if (status !== "playing") return
    const timer = setInterval(() => {
      dirRef.current = nextDirRef.current
      const res = stepSnake(snakeRef.current, dirRef.current, foodRef.current, SNAKE_SIZE)
      if (res.dead) {
        setStatus("over")
        if (scoreRef.current > bestRef.current) {
          bestRef.current = scoreRef.current
          setBest(scoreRef.current)
        }
        feedbackRef.current("boom")
        return
      }
      snakeRef.current = res.snake
      if (res.ate) {
        scoreRef.current += 10
        setScore(scoreRef.current)
        if (scoreRef.current > bestRef.current) {
          bestRef.current = scoreRef.current
          setBest(scoreRef.current)
        }
        foodRef.current = randomFood(res.snake, SNAKE_SIZE)
        if (!foodRef.current) {
          setStatus("won")
          feedbackRef.current("win")
        } else {
          feedbackRef.current("pop")
        }
      }
      setTick((t) => t + 1)
    }, intervalMs)
    return () => clearInterval(timer)
  }, [status, intervalMs])

  function start() {
    snakeRef.current = initialSnake()
    foodRef.current = randomFood(snakeRef.current, SNAKE_SIZE)
    dirRef.current = "right"
    nextDirRef.current = "right"
    scoreRef.current = 0
    setScore(0)
    setStatus("playing")
    setTick((t) => t + 1)
    feedback("tap")
  }

  function togglePause() {
    if (status === "playing") {
      setStatus("paused")
      feedback("tap")
    } else if (status === "paused") {
      setStatus("playing")
      feedback("tap")
    }
  }

  function turn(dir: SnakeDir) {
    // 防反向：以当前实际前进方向为准（连按两键也不能掉头撞自己）
    if (isOppositeDir(dirRef.current, dir)) return
    nextDirRef.current = dir
  }

  const canvasCap = 340
  const snake = snakeRef.current
  const food = foodRef.current

  // 手势操作（Kyle 指定）：棋盘上滑动转向，滑过 24pt 立即转向，一次滑动只转一次
  const swipeFiredRef = useRef(false)
  const swipe = (details: any) => {
    if (swipeFiredRef.current || status !== "playing") return
    const dir = snakeSwipeDir(details.translation.width, details.translation.height)
    if (!dir) return
    swipeFiredRef.current = true
    turn(dir)
  }

  return (
    <Screen pal={pal} title={L("贪吃蛇", "貪吃蛇", "Snake")} onBack={onBack}>
      <GlassCard pal={pal} padding={12}>
        <HStack spacing={14} alignment="center" frame={{ maxWidth: "infinity" }} padding={{ horizontal: 2 }}>
          <Text font={16} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1}>
            {L(`分数 ${score}`, `分數 ${score}`, `Score ${score}`)}
          </Text>
          <Text font={13} fontWeight="semibold" foregroundStyle={pal.sub} lineLimit={1}>
            {L(`长度 ${snake.length}`, `長度 ${snake.length}`, `Length ${snake.length}`)}
          </Text>
          <Spacer />
          <Text font={13} fontWeight="semibold" foregroundStyle={pal.sub} lineLimit={1}>
            {L(`最高 ${Math.max(best, score)}`, `最高 ${Math.max(best, score)}`, `Best ${Math.max(best, score)}`)}
          </Text>
        </HStack>
        <VStack frame={{ maxWidth: "infinity", height: canvasCap }} onDragGesture={{ minDistance: 12, onChanged: swipe, onEnded: () => { swipeFiredRef.current = false } }}>
          <GeometryReader>
          {(proxy) => {
            const boardPx = Math.min(canvasCap, Math.floor(proxy.size.width))
            return (
              <VStack alignment="center" frame={{ maxWidth: "infinity", height: canvasCap }}>
                <Canvas
                  frame={{ width: boardPx, height: boardPx }}
                  draw={(ctx: any, size: any) => {
                    const w = size?.width ?? boardPx
                    const cell = w / SNAKE_SIZE
                    ctx.fillStyle = pal.dark ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.45)"
                    ctx.fillRect(0, 0, w, w)
                    ctx.strokeStyle = pal.dark ? "rgba(255,255,255,0.05)" : "rgba(23,20,31,0.05)"
                    ctx.lineWidth = 1
                    for (let i = 1; i < SNAKE_SIZE; i++) {
                      ctx.beginPath()
                      ctx.moveTo(i * cell, 0)
                      ctx.lineTo(i * cell, w)
                      ctx.stroke()
                      ctx.beginPath()
                      ctx.moveTo(0, i * cell)
                      ctx.lineTo(w, i * cell)
                      ctx.stroke()
                    }
                    if (food) {
                      ctx.fillStyle = "#FF5C5C"
                      ctx.beginPath()
                      ctx.arc((food.x + 0.5) * cell, (food.y + 0.5) * cell, cell * 0.36, 0, Math.PI * 2)
                      ctx.fill()
                    }
                    snake.forEach((p, i) => {
                      const inset = i === 0 ? 1 : 2
                      ctx.fillStyle = i === 0 ? "#12B76A" : i % 2 === 0 ? "#2FBF9B" : "#25A87F"
                      ctx.fillRect(p.x * cell + inset, p.y * cell + inset, cell - inset * 2, cell - inset * 2)
                    })
                    // 蛇头眼睛（朝向当前方向）
                    const head = snake[0]
                    const d = SNAKE_DELTAS[dirRef.current]
                    const ex = (head.x + 0.5) * cell + d.x * cell * 0.14
                    const ey = (head.y + 0.5) * cell + d.y * cell * 0.14
                    const px = d.y !== 0 ? cell * 0.18 : 0
                    const py = d.x !== 0 ? cell * 0.18 : 0
                    ctx.fillStyle = "#FFFFFF"
                    ;[-1, 1].forEach((s) => {
                      ctx.beginPath()
                      ctx.arc(ex + px * s, ey + py * s, cell * 0.11, 0, Math.PI * 2)
                      ctx.fill()
                    })
                  }}
                />
              </VStack>
            )
          }}
          </GeometryReader>
        </VStack>
        <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
          <Spacer />
          <VStack
            frame={{ width: 64, height: 64 }}
            background={{ style: pal.chip, shape: { type: "rect", cornerRadius: 20 } }}
            overlay={<HitLayer action={togglePause} radius={20} width={64} height={64} />}
          >
            <Image
              systemName={status === "paused" ? "play.fill" : "pause.fill"}
              font={22}
              fontWeight="bold"
              foregroundStyle={status === "playing" || status === "paused" ? pal.text : pal.faint}
              frame={{ width: 64, height: 64 }}
            />
          </VStack>
          <Spacer />
        </HStack>
        <ResultBanner
          pal={pal}
          text={
            status === "over"
              ? L("撞上了", "撞上了", "Crashed")
              : status === "won"
                ? L("棋盘吃满了！", "棋盤吃滿了！", "Board cleared!")
                : status === "paused"
                  ? L("已暂停", "已暫停", "Paused")
                  : ""
          }
          sub={
            status === "over" || status === "won"
              ? L(
                  `本局 ${score} 分，最高 ${Math.max(best, score)} 分`,
                  `本局 ${score} 分，最高 ${Math.max(best, score)} 分`,
                  `Score ${score}, best ${Math.max(best, score)}`,
                )
              : undefined
          }
        />
        <PrimaryButton
          pal={pal}
          title={
            status === "idle"
              ? L("开始", "開始", "Start")
              : status === "paused"
                ? L("继续", "繼續", "Resume")
                : L("重新开始", "重新開始", "Restart")
          }
          action={status === "paused" ? togglePause : start}
        />
      </GlassCard>
      <Hint
        pal={pal}
        text={L(
          "操作说明：在棋盘上上下左右滑动控制蛇头方向，吃到红果子 +10 分并变长，速度也会越来越快；撞墙或咬到自己结束。按钮暂停。",
          "操作說明：在棋盤上上下左右滑動控制蛇頭方向，吃到紅果子 +10 分並變長，速度也會越來越快；撞牆或咬到自己結束。按鈕暫停。",
          "How to play: swipe on the board to steer. Each red fruit scores 10, grows the snake and speeds it up. Hitting a wall or yourself ends the game. Button pauses.",
        )}
      />
    </Screen>
  )
}
