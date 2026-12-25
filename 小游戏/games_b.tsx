/**
 * games_b.tsx — 小游戏 · 玩法组 B
 * 数独 / 数字华容道 / 五子棋
 * 全部原创实现；格子死宽高 + HitLayer 整面点击，不用 Button 包格子。
 * 纯逻辑函数均导出，供集成测试直接调用。
 */

import { HStack, Spacer, Text, VStack, useEffect, useRef, useState } from "scripting"
import { TOOL_COLORS, ToolProps, makeL, useSavedState } from "./theme"
import { Chip, GlassCard, Hint, HitLayer, PrimaryButton, ResultBanner, Screen } from "./ui"

type Props = ToolProps & { onBack: () => void }

/** 秒 -> m:ss */
export function formatClock(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${s < 10 ? "0" : ""}${s}`
}

/** 计时 hook：running 时每秒 +1，卸载/停止自动清 interval */
function useElapsed(running: boolean): [number, (v: number) => void] {
  const [sec, setSec] = useState(0)
  useEffect(() => {
    if (!running) return
    const iv = setInterval(() => setSec((s) => s + 1), 1000)
    return () => clearInterval(iv)
  }, [running])
  return [sec, setSec]
}

function shuffled<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const t = a[i]
    a[i] = a[j]
    a[j] = t
  }
  return a
}

// ================================================================ 数独

export type SudokuDifficulty = "easy" | "medium" | "hard"

/** 各档目标挖空数（唯一解校验下实际可能略少） */
export const SUDOKU_HOLES: Record<SudokuDifficulty, number> = {
  easy: 36,
  medium: 46,
  hard: 54,
}

/** 某格当前可填数字（行/列/宫未出现） */
export function sudokuCandidates(board: number[], idx: number): number[] {
  if (board[idx] !== 0) return []
  const r = Math.floor(idx / 9)
  const c = idx % 9
  const used = new Set<number>()
  for (let i = 0; i < 9; i++) {
    used.add(board[r * 9 + i])
    used.add(board[i * 9 + c])
    used.add(board[(Math.floor(r / 3) * 3 + Math.floor(i / 3)) * 9 + Math.floor(c / 3) * 3 + (i % 3)])
  }
  const out: number[] = []
  for (let d = 1; d <= 9; d++) if (!used.has(d)) out.push(d)
  return out
}

/** 生成一个完整数独解（回溯 + 数字乱序） */
export function generateSudokuSolution(rng: () => number = Math.random): number[] {
  const board = new Array(81).fill(0)
  const fill = (pos: number): boolean => {
    if (pos === 81) return true
    if (board[pos] !== 0) return fill(pos + 1)
    for (const d of shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9], rng)) {
      if (sudokuCandidates(board, pos).includes(d)) {
        board[pos] = d
        if (fill(pos + 1)) return true
        board[pos] = 0
      }
    }
    return false
  }
  fill(0)
  return board
}

/**
 * 数解的个数（数到 limit 即停）。MRV 选格保证速度。
 * 节点预算耗尽返回 -1（未知），生成时按「非唯一」处理，性能优先。
 */
export function countSudokuSolutions(board: number[], limit = 2, nodeBudget = 30000): number {
  const b = [...board]
  let nodes = 0
  const solve = (): number => {
    if (++nodes > nodeBudget) return -1
    let best = -1
    let bestCands: number[] = []
    for (let i = 0; i < 81; i++) {
      if (b[i] !== 0) continue
      const cands = sudokuCandidates(b, i)
      if (cands.length === 0) return 0
      if (best === -1 || cands.length < bestCands.length) {
        best = i
        bestCands = cands
        if (cands.length === 1) break
      }
    }
    if (best === -1) return 1
    let total = 0
    for (const d of bestCands) {
      b[best] = d
      const n = solve()
      b[best] = 0
      if (n === -1) return -1
      total += n
      if (total >= limit) return total
    }
    return total
  }
  return solve()
}

/** 生成题目：完整解随机挖空，每挖一格校验唯一解；保证可解且唯一（预算内） */
export function generateSudoku(
  difficulty: SudokuDifficulty,
  rng: () => number = Math.random,
): { puzzle: number[]; solution: number[]; holes: number } {
  const solution = generateSudokuSolution(rng)
  const puzzle = [...solution]
  const target = SUDOKU_HOLES[difficulty]
  let holes = 0
  for (const idx of shuffled(
    Array.from({ length: 81 }, (_, i) => i),
    rng,
  )) {
    if (holes >= target) break
    const keep = puzzle[idx]
    puzzle[idx] = 0
    if (countSudokuSolutions(puzzle, 2) === 1) {
      holes++
    } else {
      puzzle[idx] = keep
    }
  }
  return { puzzle, solution, holes }
}

/** 冲突格下标：同行/列/宫出现重复数字的格子（空位不算） */
export function sudokuConflicts(board: number[]): number[] {
  const bad = new Set<number>()
  const scan = (cells: number[]) => {
    const seen = new Map<number, number>()
    for (const i of cells) {
      const v = board[i]
      if (v === 0) continue
      if (seen.has(v)) {
        bad.add(i)
        bad.add(seen.get(v) as number)
      } else {
        seen.set(v, i)
      }
    }
  }
  for (let r = 0; r < 9; r++) scan(Array.from({ length: 9 }, (_, c) => r * 9 + c))
  for (let c = 0; c < 9; c++) scan(Array.from({ length: 9 }, (_, r) => r * 9 + c))
  for (let br = 0; br < 3; br++)
    for (let bc = 0; bc < 3; bc++)
      scan(
        Array.from({ length: 9 }, (_, i) => (br * 3 + Math.floor(i / 3)) * 9 + bc * 3 + (i % 3)),
      )
  return [...bad]
}

/** 是否已完整且无冲突（即通关） */
export function isSudokuComplete(board: number[]): boolean {
  return board.every((v) => v !== 0) && sudokuConflicts(board).length === 0
}

const SUDOKU_CELL = 34 // 棋盘总宽336，375屏内容宽339也放得下
const SUDOKU_HINT_LIMIT = 3

export function SudokuGame({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [difficulty, setDifficulty] = useState<SudokuDifficulty>("easy")
  const [game, setGame] = useState(() => generateSudoku("easy"))
  const [board, setBoard] = useState<number[]>(() => [...game.puzzle])
  const [selected, setSelected] = useState(-1)
  const [hinted, setHinted] = useState<number[]>([])
  const [hintsUsed, setHintsUsed] = useState(0)
  const [errorCells, setErrorCells] = useState<number[]>([])
  const [checkInfo, setCheckInfo] = useState<{ kind: string; n: number }>({ kind: "", n: 0 })
  const [won, setWon] = useState(false)
  const [seconds, setSeconds] = useElapsed(!won)
  const [bestMap, setBestMap] = useSavedState<Record<string, number>>("best.sudoku", {})

  const accent = TOOL_COLORS.sudoku[0]
  const best = bestMap[difficulty] || 0
  const selVal = selected >= 0 ? board[selected] : 0

  function newGame(diff: SudokuDifficulty, force = false) {
    if (!force && diff === difficulty) return // 点当前档位不误重置进度
    const g = generateSudoku(diff)
    setDifficulty(diff)
    setGame(g)
    setBoard([...g.puzzle])
    setSelected(-1)
    setHinted([])
    setHintsUsed(0)
    setErrorCells([])
    setCheckInfo({ kind: "", n: 0 })
    setWon(false)
    setSeconds(0)
    feedback("flip")
  }

  function finishIfWon(next: number[]) {
    if (!isSudokuComplete(next)) return false
    setWon(true)
    feedback("win")
    if (bestMap[difficulty] === undefined || seconds < best) {
      setBestMap({ ...bestMap, [difficulty]: seconds })
    }
    return true
  }

  function place(d: number) {
    if (won) return
    if (selected < 0 || game.puzzle[selected] !== 0 || hinted.includes(selected)) {
      feedback("error")
      return
    }
    if (d !== 0 && board[selected] !== d && board.filter((v) => v === d).length >= 9) {
      feedback("error") // 该数字已填满9个，再填必然冲突
      return
    }
    const next = board.map((v, i) => (i === selected ? d : v))
    setBoard(next)
    setErrorCells([])
    setCheckInfo({ kind: "", n: 0 })
    feedback(d === 0 ? "tap" : "pop")
    if (!finishIfWon(next) && next.every((v) => v !== 0)) {
      const bad = sudokuConflicts(next)
      setErrorCells(bad)
      setCheckInfo({ kind: "bad", n: bad.length })
      feedback("error")
    }
  }

  function check() {
    if (won) return
    const bad = sudokuConflicts(board)
    setErrorCells(bad)
    setCheckInfo({ kind: bad.length ? "bad" : "ok", n: bad.length })
    feedback(bad.length ? "error" : "pop")
  }

  function hint() {
    if (won || hintsUsed >= SUDOKU_HINT_LIMIT) {
      feedback("error")
      return
    }
    let target =
      selected >= 0 && game.puzzle[selected] === 0 && board[selected] !== game.solution[selected]
        ? selected
        : board.findIndex((v, i) => v !== game.solution[i])
    if (target < 0) return
    const next = board.map((v, i) => (i === target ? game.solution[i] : v))
    setBoard(next)
    setHinted([...hinted, target])
    setHintsUsed(hintsUsed + 1)
    setSelected(target)
    setErrorCells([])
    setCheckInfo({ kind: "", n: 0 })
    feedback("pop")
    finishIfWon(next)
  }

  const cellView = (idx: number) => {
    const r = Math.floor(idx / 9)
    const c = idx % 9
    const given = game.puzzle[idx] !== 0
    const isHint = hinted.includes(idx)
    const isSel = idx === selected
    const sameUnit =
      selected >= 0 &&
      (r === Math.floor(selected / 9) ||
        c === selected % 9 ||
        (Math.floor(r / 3) === Math.floor(selected / 27) &&
          Math.floor(c / 3) === Math.floor((selected % 9) / 3)))
    const sameNum = selVal !== 0 && board[idx] === selVal
    const isError = errorCells.includes(idx)
    const bg = isError
      ? "rgba(255,69,58,0.45)"
      : isSel
        ? accent
        : sameNum
          ? pal.dark
            ? "rgba(91,140,255,0.45)"
            : "rgba(91,140,255,0.35)"
          : sameUnit
            ? pal.dark
              ? "rgba(255,255,255,0.13)"
              : "rgba(23,20,31,0.08)"
            : pal.dark
              ? "rgba(255,255,255,0.05)"
              : "rgba(255,255,255,0.55)"
    return (
      <VStack
        key={idx}
        overlay={<HitLayer radius={6} action={() => { setSelected(idx); feedback("tap") }} />}
        frame={{ width: SUDOKU_CELL, height: SUDOKU_CELL }}
        background={{ style: bg, shape: { type: "rect", cornerRadius: 6 } }}
      >
        {/* 子内容铺满 frame，否则 overlay 点击层只覆盖文字大小（华容道真机实测） */}
        <VStack frame={{ width: SUDOKU_CELL, height: SUDOKU_CELL }}>
          <Text
            font={19}
            fontWeight={given ? "bold" : "semibold"}
            foregroundStyle={
              isSel ? "#FFFFFF" : given ? pal.text : isHint ? "#12B76A" : accent
            }
            lineLimit={1}
          >
            {board[idx] === 0 ? " " : String(board[idx])}
          </Text>
        </VStack>
      </VStack>
    )
  }

  const digitCount = (d: number) => board.filter((v) => v === d).length

  return (
    <Screen pal={pal} title={L("数独", "數獨", "Sudoku")} onBack={onBack}>
      <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
        <Spacer />
        <Chip pal={pal} title={L("简单", "簡單", "Easy")} selected={difficulty === "easy"} action={() => newGame("easy")} />
        <Chip pal={pal} title={L("中等", "中等", "Medium")} selected={difficulty === "medium"} action={() => newGame("medium")} />
        <Chip pal={pal} title={L("困难", "困難", "Hard")} selected={difficulty === "hard"} action={() => newGame("hard")} />
        <Spacer />
      </HStack>

      <HStack frame={{ maxWidth: "infinity" }}>
        <Spacer />
        <VStack
          spacing={4}
          padding={8}
          background={{ style: pal.card, shape: { type: "rect", cornerRadius: 20 } }}
        >
          {[0, 1, 2].map((br) => (
            <HStack key={br} spacing={4}>
              {[0, 1, 2].map((bc) => (
                <VStack key={bc} spacing={1}>
                  {[0, 1, 2].map((r) => (
                    <HStack key={r} spacing={1}>
                      {[0, 1, 2].map((c) => cellView((br * 3 + r) * 9 + bc * 3 + c))}
                    </HStack>
                  ))}
                </VStack>
              ))}
            </HStack>
          ))}
        </VStack>
        <Spacer />
      </HStack>

      <GlassCard pal={pal} padding={14}>
        <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
          <Text font={15} fontWeight="semibold" foregroundStyle={pal.text} lineLimit={1} minScaleFactor={0.75}>
            {L(`用时 ${formatClock(seconds)}`, `用時 ${formatClock(seconds)}`, `Time ${formatClock(seconds)}`)}
          </Text>
          <Spacer />
          <Text font={15} fontWeight="semibold" foregroundStyle={pal.sub} lineLimit={1} minScaleFactor={0.75}>
            {bestMap[difficulty] !== undefined
              ? L(`最佳 ${formatClock(best)}`, `最佳 ${formatClock(best)}`, `Best ${formatClock(best)}`)
              : L("最佳 —", "最佳 —", "Best —")}
          </Text>
          <Spacer />
          <Text font={15} fontWeight="semibold" foregroundStyle={pal.sub} lineLimit={1} minScaleFactor={0.75}>
            {L(
              `提示剩 ${SUDOKU_HINT_LIMIT - hintsUsed}`,
              `提示剩 ${SUDOKU_HINT_LIMIT - hintsUsed}`,
              `Hints ${SUDOKU_HINT_LIMIT - hintsUsed}`,
            )}
          </Text>
        </HStack>
      </GlassCard>

      <HStack spacing={4} frame={{ maxWidth: "infinity" }}>
        <Spacer />
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => {
          const done = digitCount(d) >= 9
          return (
            <VStack
              key={d}
              spacing={0}
              overlay={<HitLayer radius={12} action={() => place(d)} />}
              frame={{ width: 33, height: 52 }}
              background={{
                style: selVal === d ? accent : pal.chip,
                shape: { type: "rect", cornerRadius: 12 },
              }}
            >
              {/* 子内容铺满 frame，否则点击层只覆盖两行文字大小 */}
              <VStack spacing={0} frame={{ width: 33, height: 52 }}>
                <Text
                  font={20}
                  fontWeight="bold"
                  foregroundStyle={selVal === d ? "#FFFFFF" : done ? pal.faint : pal.text}
                  lineLimit={1}
                >
                  {String(d)}
                </Text>
                <Text
                  font={10}
                  foregroundStyle={selVal === d ? "#FFFFFF" : pal.faint}
                  lineLimit={1}
                >
                  {String(Math.max(0, 9 - digitCount(d)))}
                </Text>
              </VStack>
            </VStack>
          )
        })}
        <Spacer />
      </HStack>

      <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
        <Spacer />
        <Chip pal={pal} title={L("清除", "清除", "Erase")} action={() => place(0)} />
        <Chip pal={pal} title={L("查错", "查錯", "Check")} action={check} />
        <Chip
          pal={pal}
          title={L("提示", "提示", "Hint")}
          selected={hintsUsed < SUDOKU_HINT_LIMIT}
          action={hint}
        />
        <Spacer />
      </HStack>

      {won ? (
        <ResultBanner
          pal={pal}
          text={L("🎉 通关！", "🎉 通關！", "🎉 Solved!")}
          sub={L(
            `用时 ${formatClock(seconds)} · 用了 ${hintsUsed} 次提示`,
            `用時 ${formatClock(seconds)} · 用了 ${hintsUsed} 次提示`,
            `Time ${formatClock(seconds)} · ${hintsUsed} hints used`,
          )}
        />
      ) : checkInfo.kind === "bad" ? (
        <Hint
          pal={pal}
          text={L(
            `有 ${checkInfo.n} 格冲突，已标红`,
            `有 ${checkInfo.n} 格衝突，已標紅`,
            `${checkInfo.n} conflicting cells highlighted`,
          )}
        />
      ) : checkInfo.kind === "ok" ? (
        <Hint pal={pal} text={L("目前没有冲突，继续加油", "目前沒有衝突，繼續加油", "No conflicts so far")} />
      ) : (
        <Hint
          pal={pal}
          text={L(
            "点选格子，再点下方数字填入",
            "點選格子，再點下方數字填入",
            "Tap a cell, then tap a digit below",
          )}
        />
      )}

      <PrimaryButton pal={pal} title={L("新局", "新局", "New Game")} action={() => newGame(difficulty, true)} />
    </Screen>
  )
}

// ================================================================ 数字华容道

/** 完成态：1..n*n-1, 0（0 为空格） */
export function slidingSolved(size: number): number[] {
  return Array.from({ length: size * size }, (_, i) => (i + 1) % (size * size))
}

export function isSlidingSolved(board: number[]): boolean {
  return board.every((v, i) => v === (i + 1) % board.length)
}

/** 与空格相邻（上下左右）的格子下标 */
export function slidingMovable(board: number[], size: number): number[] {
  const blank = board.indexOf(0)
  const r = Math.floor(blank / size)
  const c = blank % size
  const out: number[] = []
  if (r > 0) out.push(blank - size)
  if (r < size - 1) out.push(blank + size)
  if (c > 0) out.push(blank - 1)
  if (c < size - 1) out.push(blank + 1)
  return out
}

/** 点击 idx：与空格相邻则滑动，返回新棋盘；否则返回 null */
export function slideTile(board: number[], size: number, idx: number): number[] | null {
  if (!slidingMovable(board, size).includes(idx)) return null
  const blank = board.indexOf(0)
  const next = [...board]
  next[blank] = next[idx]
  next[idx] = 0
  return next
}

export type SlidingSwipeResult =
  | { kind: "ignore" }
  | { kind: "invalid" }
  | { kind: "move"; target: number }

/**
 * 华容道滑动判定：手指在 idx 方块上滑动 dx/dy（pt，向右/向下为正）。
 * - 主轴位移 < threshold：ignore（小滑动/误触，不反馈、不计步）
 * - 斜滑按主轴取方向（|dx|>=|dy| 取水平，否则垂直）
 * - 只有朝相邻空格方向滑才 move，target 为空格下标；其余（错方向、
 *   非相邻方块、在空格上滑）为 invalid。
 */
export function resolveSlidingSwipe(
  board: number[],
  size: number,
  idx: number,
  dx: number,
  dy: number,
  threshold = 20,
): SlidingSwipeResult {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return { kind: "ignore" }
  if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return { kind: "ignore" }
  if (idx < 0 || idx >= board.length || board[idx] === 0) return { kind: "invalid" }
  const blank = board.indexOf(0)
  const r = Math.floor(idx / size)
  const c = idx % size
  const br = Math.floor(blank / size)
  const bc = blank % size
  const horizontal = Math.abs(dx) >= Math.abs(dy)
  const towardBlank = horizontal
    ? br === r && bc === c + Math.sign(dx)
    : bc === c && br === r + Math.sign(dy)
  return towardBlank ? { kind: "move", target: blank } : { kind: "invalid" }
}

/**
 * 打乱：从完成态随机移动（不走回头路），保证可解。
 * 3x3 走 80 步、4x4 走 160 步；若恰好回到完成态继续走。
 */
export function shuffleSliding(size: number, rng: () => number = Math.random): number[] {
  let board = slidingSolved(size)
  const steps = size === 3 ? 80 : 160
  let prevBlank = -1
  for (let s = 0; s < steps || isSlidingSolved(board); s++) {
    const blank = board.indexOf(0)
    const options = slidingMovable(board, size).filter((i) => i !== prevBlank)
    const pick = options[Math.floor(rng() * options.length)]
    prevBlank = blank
    board = slideTile(board, size, pick) as number[]
  }
  return board
}

export function SlidingGame({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [size, setSize] = useState(3)
  const [board, setBoard] = useState<number[]>(() => shuffleSliding(3))
  const [moves, setMoves] = useState(0)
  const [started, setStarted] = useState(false)
  const [won, setWon] = useState(false)
  const [seconds, setSeconds] = useElapsed(started && !won)
  const [bestMap, setBestMap] = useSavedState<Record<string, { moves: number; time: number }>>(
    "best.sliding",
    {},
  )

  const boardRef = useRef(board)
  const movesRef = useRef(0)
  const sizeRef = useRef(size)
  const wonRef = useRef(false)
  // 一次滑动只处理一次；滑动后短暂抑制随之而来的 tap，避免一步变两步
  const swipeHandledRef = useRef(false)
  const suppressTapRef = useRef(false)
  const accent = TOOL_COLORS.sliding[0]
  const best = bestMap[String(size)]
  const gap = 6
  const cell = size === 3 ? 104 : 76 // 总宽340/338，390屏不顶格

  function newGame(nextSize: number, force = false) {
    if (!force && nextSize === size) return
    const fresh = shuffleSliding(nextSize)
    boardRef.current = fresh
    movesRef.current = 0
    sizeRef.current = nextSize
    wonRef.current = false
    swipeHandledRef.current = false
    suppressTapRef.current = false
    setSize(nextSize)
    setBoard(fresh)
    setMoves(0)
    setStarted(false)
    setWon(false)
    setSeconds(0)
    feedback("flip")
  }

  function applySlide(idx: number): boolean {
    if (wonRef.current) return false
    const curSize = sizeRef.current
    const next = slideTile(boardRef.current, curSize, idx)
    if (!next) return false
    const nextMoves = movesRef.current + 1
    boardRef.current = next
    movesRef.current = nextMoves
    setBoard(next)
    setMoves(nextMoves)
    setStarted(true)
    if (isSlidingSolved(next)) {
      wonRef.current = true
      setWon(true)
      feedback("win")
      if (!best || nextMoves < best.moves || (nextMoves === best.moves && seconds < best.time)) {
        setBestMap({ ...bestMap, [String(curSize)]: { moves: nextMoves, time: seconds } })
      }
    } else {
      feedback("tap")
    }
    return true
  }

  /** 点按兜底：点空格旁边的方块滑动 */
  function tap(idx: number) {
    if (suppressTapRef.current || wonRef.current) return
    if (!applySlide(idx)) feedback("error")
  }

  /** 手势：在方块上朝空格滑动；错方向滑给一次 error 反馈，不动不计步 */
  function swipe(idx: number, dx: number, dy: number) {
    if (swipeHandledRef.current || wonRef.current) return
    const res = resolveSlidingSwipe(boardRef.current, sizeRef.current, idx, dx, dy)
    if (res.kind === "ignore") return
    swipeHandledRef.current = true
    suppressTapRef.current = true
    if (res.kind === "move") applySlide(idx)
    else feedback("error")
  }

  function swipeEnded() {
    swipeHandledRef.current = false
    // tap 若紧随滑动结束触发，仍在抑制窗口内；稍后放行正常点按
    setTimeout(() => {
      suppressTapRef.current = false
    }, 80)
  }

  const cellView = (idx: number) => {
    const v = board[idx]
    const home = v !== 0 && v === idx + 1
    return (
      <VStack
        key={idx}
        overlay={
          // 整格手势层：定死宽高铺满方块，点按与滑动都在同一层接，
          // 避免 overlay 点击层挡住父视图拖动手势
          <VStack
            frame={{ width: cell, height: cell }}
            background={{
              style: "rgba(0,0,0,0.001)",
              shape: { type: "rect", cornerRadius: 16 },
            }}
            onTapGesture={() => tap(idx)}
            onDragGesture={{
              minDistance: 8,
              onChanged: (details: any) =>
                swipe(idx, details.translation.width, details.translation.height),
              onEnded: swipeEnded,
            }}
          />
        }
        frame={{ width: cell, height: cell }}
        background={{
          style:
            v === 0
              ? pal.dark
                ? "rgba(255,255,255,0.04)"
                : "rgba(23,20,31,0.05)"
              : home
                ? accent
                : pal.chip,
          shape: { type: "rect", cornerRadius: 16 },
        }}
        glassEffect={
          v === 0
            ? undefined
            : ({ glass: UIGlass.regular().interactive(), shape: { type: "rect", cornerRadius: 16 } } as any)
        }
      >
        {/* 子内容铺满 frame，否则 overlay 点击层只覆盖中间文字（Kyle 真机实测整块点不动） */}
        <VStack frame={{ width: cell, height: cell }}>
          <Text
            font={size === 3 ? 40 : 32}
            fontWeight="bold"
            foregroundStyle={home ? "#FFFFFF" : pal.text}
            lineLimit={1}
          >
            {v === 0 ? " " : String(v)}
          </Text>
        </VStack>
      </VStack>
    )
  }

  return (
    <Screen pal={pal} title={L("数字华容道", "數字華容道", "Sliding Puzzle")} onBack={onBack}>
      <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
        <Spacer />
        <Chip pal={pal} title="3 × 3" selected={size === 3} action={() => newGame(3)} />
        <Chip pal={pal} title="4 × 4" selected={size === 4} action={() => newGame(4)} />
        <Spacer />
      </HStack>

      <HStack frame={{ maxWidth: "infinity" }}>
        <Spacer />
        <VStack
          spacing={gap}
          padding={7}
          background={{ style: pal.card, shape: { type: "rect", cornerRadius: 22 } }}
        >
          {Array.from({ length: size }, (_, r) => (
            <HStack key={r} spacing={gap}>
              {Array.from({ length: size }, (_, c) => cellView(r * size + c))}
            </HStack>
          ))}
        </VStack>
        <Spacer />
      </HStack>

      <GlassCard pal={pal} padding={14}>
        <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
          <Text font={15} fontWeight="semibold" foregroundStyle={pal.text} lineLimit={1} minScaleFactor={0.75}>
            {L(`步数 ${moves}`, `步數 ${moves}`, `Moves ${moves}`)}
          </Text>
          <Spacer />
          <Text font={15} fontWeight="semibold" foregroundStyle={pal.text} lineLimit={1} minScaleFactor={0.75}>
            {L(`用时 ${formatClock(seconds)}`, `用時 ${formatClock(seconds)}`, `Time ${formatClock(seconds)}`)}
          </Text>
          <Spacer />
          <Text font={15} fontWeight="semibold" foregroundStyle={pal.sub} lineLimit={1} minScaleFactor={0.75}>
            {best
              ? L(
                  `最佳 ${best.moves} 步 · ${formatClock(best.time)}`,
                  `最佳 ${best.moves} 步 · ${formatClock(best.time)}`,
                  `Best ${best.moves} · ${formatClock(best.time)}`,
                )
              : L("最佳 —", "最佳 —", "Best —")}
          </Text>
        </HStack>
      </GlassCard>

      {won ? (
        <ResultBanner
          pal={pal}
          text={L("🎉 拼好了！", "🎉 拼好了！", "🎉 Solved!")}
          sub={L(
            `${moves} 步 · 用时 ${formatClock(seconds)}`,
            `${moves} 步 · 用時 ${formatClock(seconds)}`,
            `${moves} moves · ${formatClock(seconds)}`,
          )}
        />
      ) : (
        <Hint
          pal={pal}
          text={L(
            "在空格旁边的方块上朝空格滑动（也可点按方块），把数字排成顺序",
            "在空格旁邊的方塊上朝空格滑動（也可點按方塊），把數字排成順序",
            "Swipe a tile next to the blank toward the blank (or tap it) to put the numbers in order",
          )}
        />
      )}

      <PrimaryButton
        pal={pal}
        title={L("重新打乱", "重新打亂", "Shuffle Again")}
        action={() => newGame(size, true)}
      />
    </Screen>
  )
}

// ================================================================ 五子棋

export const GOMOKU_SIZE = 13
/** 棋子：0 空 / 1 黑 / 2 白 */
export type GomokuStone = 0 | 1 | 2

const GOMOKU_DIRS: [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
]

/** 以 idx 为中心、player 连成的整条线（四个方向取最长一条）；不足五连返回该最长线 */
export function gomokuLineThrough(board: number[], idx: number, player: number): number[] {
  const r0 = Math.floor(idx / GOMOKU_SIZE)
  const c0 = idx % GOMOKU_SIZE
  let best: number[] = [idx]
  for (const [dr, dc] of GOMOKU_DIRS) {
    const line = [idx]
    for (const sign of [1, -1]) {
      let r = r0 + dr * sign
      let c = c0 + dc * sign
      while (
        r >= 0 && r < GOMOKU_SIZE && c >= 0 && c < GOMOKU_SIZE &&
        board[r * GOMOKU_SIZE + c] === player
      ) {
        line.push(r * GOMOKU_SIZE + c)
        r += dr * sign
        c += dc * sign
      }
    }
    if (line.length > best.length) best = line
  }
  return best
}

/** idx 处落子是否构成五连（board[idx] 须已是该子） */
export function gomokuIsWinAt(board: number[], idx: number): boolean {
  const player = board[idx]
  if (!player) return false
  return gomokuLineThrough(board, idx, player).length >= 5
}

/** 全盘胜者：1 黑 / 2 白 / 0 无（供测试与判定） */
export function gomokuWinner(board: number[]): GomokuStone {
  for (let i = 0; i < board.length; i++) {
    if (board[i] && gomokuIsWinAt(board, i)) return board[i] as GomokuStone
  }
  return 0
}

export function gomokuIsFull(board: number[]): boolean {
  return board.every((v) => v !== 0)
}

/** 在 idx 落 player 的棋形评分：连子数 + 活口数，四方向求和 */
export function gomokuPointScore(board: number[], idx: number, player: number): number {
  const r0 = Math.floor(idx / GOMOKU_SIZE)
  const c0 = idx % GOMOKU_SIZE
  let total = 0
  for (const [dr, dc] of GOMOKU_DIRS) {
    let count = 1
    let open = 0
    for (const sign of [1, -1]) {
      let r = r0 + dr * sign
      let c = c0 + dc * sign
      while (
        r >= 0 && r < GOMOKU_SIZE && c >= 0 && c < GOMOKU_SIZE &&
        board[r * GOMOKU_SIZE + c] === player
      ) {
        count++
        r += dr * sign
        c += dc * sign
      }
      if (r >= 0 && r < GOMOKU_SIZE && c >= 0 && c < GOMOKU_SIZE && board[r * GOMOKU_SIZE + c] === 0) {
        open++
      }
    }
    if (count >= 5) total += 100000
    else if (count === 4) total += open === 2 ? 12000 : open === 1 ? 1200 : 0
    else if (count === 3) total += open === 2 ? 1200 : open === 1 ? 120 : 0
    else if (count === 2) total += open === 2 ? 120 : open === 1 ? 12 : 0
    else total += open === 2 ? 6 : 1
  }
  return total
}

/**
 * 简单 AI 选点：先取胜、再堵对方五连、其余按攻防评分
 * （进攻分 + 防守分×0.92，中心微加成）。只考虑已有棋子附近两格内的空位。
 * 无可下返回 -1。
 */
export function gomokuBestMove(board: number[], ai: number = 2, human: number = 1): number {
  const near = new Set<number>()
  let stones = 0
  for (let i = 0; i < board.length; i++) {
    if (!board[i]) continue
    stones++
    const r = Math.floor(i / GOMOKU_SIZE)
    const c = i % GOMOKU_SIZE
    for (let dr = -2; dr <= 2; dr++)
      for (let dc = -2; dc <= 2; dc++) {
        const rr = r + dr
        const cc = c + dc
        if (rr >= 0 && rr < GOMOKU_SIZE && cc >= 0 && cc < GOMOKU_SIZE && board[rr * GOMOKU_SIZE + cc] === 0) {
          near.add(rr * GOMOKU_SIZE + cc)
        }
      }
  }
  if (stones === 0) return Math.floor(GOMOKU_SIZE / 2) * GOMOKU_SIZE + Math.floor(GOMOKU_SIZE / 2)
  for (const idx of near) {
    if (gomokuPointScore(board, idx, ai) >= 100000) return idx // 能赢直接赢(优先于堵)
  }
  for (const idx of near) {
    if (gomokuPointScore(board, idx, human) >= 100000) return idx // 必须堵五连
  }
  let bestIdx = -1
  let bestScore = -1
  for (const idx of near) {
    const attack = gomokuPointScore(board, idx, ai)
    const defend = gomokuPointScore(board, idx, human)
    const r = Math.floor(idx / GOMOKU_SIZE)
    const c = idx % GOMOKU_SIZE
    const centerBonus = 13 - (Math.abs(r - 6) + Math.abs(c - 6))
    const score = attack + defend * 0.92 + centerBonus * 0.1
    if (score > bestScore) {
      bestScore = score
      bestIdx = idx
    }
  }
  return bestIdx
}

const GOMOKU_CELL = 25 // 棋盘总宽337(padding6)，375屏内容宽339放得下

export function GomokuGame({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [mode, setMode] = useState<"ai" | "duo">("ai")
  const [board, setBoard] = useState<number[]>(() => new Array(GOMOKU_SIZE * GOMOKU_SIZE).fill(0))
  const [history, setHistory] = useState<number[]>([])
  const [winner, setWinner] = useState<GomokuStone>(0)
  const [winLine, setWinLine] = useState<number[]>([])
  const [draw, setDraw] = useState(false)
  const [thinking, setThinking] = useState(false)
  const [score, setScore] = useSavedState<{ black: number; white: number; draw: number }>(
    "score.gomoku",
    { black: 0, white: 0, draw: 0 },
  )
  const aiTimer = useRef<any>(null)
  const busyRef = useRef(false) // 连点锁: 落子后到状态刷新前不接受第二下

  useEffect(
    () => () => {
      if (aiTimer.current) clearTimeout(aiTimer.current)
    },
    [],
  )

  // 状态刷新后释放连点锁(AI思考期由 thinking 继续锁定)
  useEffect(() => {
    if (!thinking) busyRef.current = false
  }, [history, thinking])

  const over = winner !== 0 || draw
  const turn: GomokuStone = history.length % 2 === 0 ? 1 : 2
  const lastMove = history.length ? history[history.length - 1] : -1

  function clearAiTimer() {
    if (aiTimer.current) {
      clearTimeout(aiTimer.current)
      aiTimer.current = null
    }
    setThinking(false)
  }

  function reset(nextMode: "ai" | "duo", force = false) {
    if (!force && nextMode === mode) return
    clearAiTimer()
    busyRef.current = false
    setMode(nextMode)
    setBoard(new Array(GOMOKU_SIZE * GOMOKU_SIZE).fill(0))
    setHistory([])
    setWinner(0)
    setWinLine([])
    setDraw(false)
    feedback("flip")
  }

  /** 落一子并结算；返回结算后的棋盘与是否结束 */
  function applyMove(
    curBoard: number[],
    curHistory: number[],
    idx: number,
  ): { board: number[]; history: number[]; ended: boolean } {
    const player: GomokuStone = curHistory.length % 2 === 0 ? 1 : 2
    const nextBoard = curBoard.map((v, i) => (i === idx ? player : v))
    const nextHistory = [...curHistory, idx]
    setBoard(nextBoard)
    setHistory(nextHistory)
    if (gomokuIsWinAt(nextBoard, idx)) {
      setWinner(player)
      setWinLine(gomokuLineThrough(nextBoard, idx, player))
      setScore(
        player === 1
          ? { ...score, black: score.black + 1 }
          : { ...score, white: score.white + 1 },
      )
      feedback(player === 1 || mode === "duo" ? "win" : "boom")
      return { board: nextBoard, history: nextHistory, ended: true }
    }
    if (gomokuIsFull(nextBoard)) {
      setDraw(true)
      setScore({ ...score, draw: score.draw + 1 })
      feedback("pop")
      return { board: nextBoard, history: nextHistory, ended: true }
    }
    feedback("pop")
    return { board: nextBoard, history: nextHistory, ended: false }
  }

  function tap(idx: number) {
    if (over || thinking || busyRef.current || board[idx] !== 0) return
    if (mode === "ai" && turn !== 1) return
    busyRef.current = true
    const after = applyMove(board, history, idx)
    if (after.ended || mode !== "ai") {
      setTimeout(() => { busyRef.current = false }, 0)
      return
    }
    setThinking(true)
    aiTimer.current = setTimeout(() => {
      aiTimer.current = null
      setThinking(false)
      const aiIdx = gomokuBestMove(after.board, 2, 1)
      if (aiIdx >= 0) applyMove(after.board, after.history, aiIdx)
      busyRef.current = false
    }, 380)
  }

  function undo() {
    if (history.length === 0) {
      feedback("error")
      return
    }
    clearAiTimer()
    busyRef.current = false
    // 终局后悔棋先回滚战绩, 再胜只计一次(不刷分)
    if (winner === 1) setScore({ ...score, black: Math.max(0, score.black - 1) })
    else if (winner === 2) setScore({ ...score, white: Math.max(0, score.white - 1) })
    else if (draw) setScore({ ...score, draw: Math.max(0, score.draw - 1) })
    const steps = mode === "ai" ? Math.min(2, history.length) : 1
    const nextHistory = history.slice(0, history.length - steps)
    const nextBoard = new Array(GOMOKU_SIZE * GOMOKU_SIZE).fill(0)
    nextHistory.forEach((idx, i) => {
      nextBoard[idx] = i % 2 === 0 ? 1 : 2
    })
    setHistory(nextHistory)
    setBoard(nextBoard)
    setWinner(0)
    setWinLine([])
    setDraw(false)
    feedback("tap")
  }

  const cellView = (idx: number) => {
    const v = board[idx]
    const isWin = winLine.includes(idx)
    const isLast = idx === lastMove
    const checker = (Math.floor(idx / GOMOKU_SIZE) + (idx % GOMOKU_SIZE)) % 2 === 0
    return (
      <VStack
        key={idx}
        overlay={<HitLayer radius={2} action={() => tap(idx)} />}
        frame={{ width: GOMOKU_CELL, height: GOMOKU_CELL }}
        background={{
          style: pal.dark
            ? checker
              ? "rgba(201,150,90,0.30)"
              : "rgba(201,150,90,0.20)"
            : checker
              ? "rgba(222,184,120,0.60)"
              : "rgba(222,184,120,0.42)",
          shape: { type: "rect", cornerRadius: 0 },
        }}
      >
        {/* 每格必须有子视图撑住 overlay 点击层：空位无子视图时点击层塌陷，落不了子（真机实测） */}
        <VStack frame={{ width: GOMOKU_CELL, height: GOMOKU_CELL }}>
        {v !== 0 ? (
          <VStack
            frame={{ width: 20, height: 20 }}
            background={{
              style: isWin ? pal.accent : v === 1 ? "#17141F" : "#FFFFFF",
              shape: "circle",
            }}
            shadow={{ color: "rgba(0,0,0,0.35)", radius: 2, x: 0, y: 1 }}
          >
            {isLast && !isWin ? (
              <VStack
                frame={{ width: 6, height: 6 }}
                background={{ style: pal.accent, shape: "circle" }}
              />
            ) : null}
          </VStack>
        ) : (
          <Text font={10} foregroundStyle="rgba(0,0,0,0)" lineLimit={1}>
            ·
          </Text>
        )}
        </VStack>
      </VStack>
    )
  }

  const status = winner
    ? mode === "ai"
      ? winner === 1
        ? L("🎉 你赢了！", "🎉 你贏了！", "🎉 You win!")
        : L("电脑赢了，再来一局", "電腦贏了，再來一局", "AI wins — try again")
      : winner === 1
        ? L("🎉 黑棋胜！", "🎉 黑棋勝！", "🎉 Black wins!")
        : L("🎉 白棋胜！", "🎉 白棋勝！", "🎉 White wins!")
    : draw
      ? L("棋盘下满，平局", "棋盤下滿，平局", "Board full — draw")
      : thinking
        ? L("电脑思考中…", "電腦思考中…", "AI is thinking…")
        : mode === "ai"
          ? L("轮到你（黑棋）", "輪到你（黑棋）", "Your move (Black)")
          : turn === 1
            ? L("轮到黑棋", "輪到黑棋", "Black to move")
            : L("轮到白棋", "輪到白棋", "White to move")

  return (
    <Screen pal={pal} title={L("五子棋", "五子棋", "Gomoku")} onBack={onBack}>
      <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
        <Spacer />
        <Chip
          pal={pal}
          title={L("人机对战", "人機對戰", "Vs AI")}
          selected={mode === "ai"}
          action={() => reset("ai")}
        />
        <Chip
          pal={pal}
          title={L("双人对战", "雙人對戰", "2 Players")}
          selected={mode === "duo"}
          action={() => reset("duo")}
        />
        <Spacer />
      </HStack>

      <HStack frame={{ maxWidth: "infinity" }}>
        <Spacer />
        <VStack
          spacing={0}
          padding={6}
          background={{ style: pal.card, shape: { type: "rect", cornerRadius: 18 } }}
        >
          {Array.from({ length: GOMOKU_SIZE }, (_, r) => (
            <HStack key={r} spacing={0}>
              {Array.from({ length: GOMOKU_SIZE }, (_, c) => cellView(r * GOMOKU_SIZE + c))}
            </HStack>
          ))}
        </VStack>
        <Spacer />
      </HStack>

      <GlassCard pal={pal} padding={14}>
        <VStack spacing={6} frame={{ maxWidth: "infinity" }}>
          <Text
            font={17}
            fontWeight="bold"
            foregroundStyle={pal.text}
            lineLimit={1}
            multilineTextAlignment="center"
            frame={{ maxWidth: "infinity" }}
          >
            {status}
          </Text>
          <Text
            font={14}
            foregroundStyle={pal.sub}
            lineLimit={1}
            multilineTextAlignment="center"
            frame={{ maxWidth: "infinity" }}
          >
            {mode === "ai"
              ? L(
                  `战绩 你 ${score.black} 胜 · 电脑 ${score.white} 胜 · 平 ${score.draw}`,
                  `戰績 你 ${score.black} 勝 · 電腦 ${score.white} 勝 · 平 ${score.draw}`,
                  `You ${score.black} · AI ${score.white} · Draws ${score.draw}`,
                )
              : L(
                  `战绩 黑 ${score.black} 胜 · 白 ${score.white} 胜 · 平 ${score.draw}`,
                  `戰績 黑 ${score.black} 勝 · 白 ${score.white} 勝 · 平 ${score.draw}`,
                  `Black ${score.black} · White ${score.white} · Draws ${score.draw}`,
                )}
          </Text>
        </VStack>
      </GlassCard>

      <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
        <Spacer />
        <Chip pal={pal} title={L("悔棋", "悔棋", "Undo")} action={undo} />
        <Spacer />
      </HStack>

      <PrimaryButton
        pal={pal}
        title={L("新对局", "新對局", "New Game")}
        action={() => reset(mode, true)}
      />
    </Screen>
  )
}
