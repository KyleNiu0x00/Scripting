/**
 * games_d.tsx — 小游戏 · 玩法组 D
 * 猜数字 / 黑白棋 / 记忆配对
 * 全部原创实现；文案三语（简体 / 繁體 / English），图形代码绘制，无外部素材。
 * 可点元素一律死宽高 + HitLayer 整面点击，不用 Button 包格子。
 */

import { Canvas, GeometryReader, HStack, Spacer, Text, VStack, ZStack, useEffect, useRef, useState } from "scripting"
import { TOOL_COLORS, ToolProps, makeL, useSavedState } from "./theme"
import { Chip, GlassCard, Hint, HitLayer, PrimaryButton, ResultBanner, Screen } from "./ui"

type Props = ToolProps & { onBack: () => void }

function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${s < 10 ? "0" : ""}${s}`
}

// ============================================================
// 纯逻辑（可测，集成时跑逻辑测试）
// ============================================================

/** 猜数字：guess 相对 target 的提示。high=猜大了，low=猜小了，hit=猜中 */
export type GuessHint = "high" | "low" | "hit"
export function guessHint(target: number, guess: number): GuessHint {
  if (guess === target) return "hit"
  return guess > target ? "high" : "low"
}

/** 猜数字：按提示收窄范围，返回新的 [lo, hi] */
export function guessNarrowRange(lo: number, hi: number, guess: number, hint: GuessHint): [number, number] {
  if (hint === "high") return [lo, Math.min(hi, guess - 1)]
  if (hint === "low") return [Math.max(lo, guess + 1), hi]
  return [guess, guess]
}

/** 黑白棋棋盘：0 空 / 1 黑 / 2 白，8x8 二维数组 */
export type RevBoard = number[][]
export const REV_BLACK = 1
export const REV_WHITE = 2

export function reversiInitialBoard(): RevBoard {
  const b: RevBoard = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => 0))
  b[3][3] = REV_WHITE
  b[3][4] = REV_BLACK
  b[4][3] = REV_BLACK
  b[4][4] = REV_WHITE
  return b
}

const REV_DIRS: [number, number][] = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
]

/** 在 (r,c) 落 player 子能翻转的对方棋子坐标；不合法返回空数组 */
export function reversiFlips(board: RevBoard, r: number, c: number, player: number): [number, number][] {
  if (r < 0 || r > 7 || c < 0 || c > 7 || board[r][c] !== 0) return []
  const opp = player === REV_BLACK ? REV_WHITE : REV_BLACK
  const flipped: [number, number][] = []
  for (const [dr, dc] of REV_DIRS) {
    const line: [number, number][] = []
    let nr = r + dr
    let nc = c + dc
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr][nc] === opp) {
      line.push([nr, nc])
      nr += dr
      nc += dc
    }
    if (line.length > 0 && nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr][nc] === player) {
      flipped.push(...line)
    }
  }
  return flipped
}

/** player 的全部合法落子点 */
export function reversiLegalMoves(board: RevBoard, player: number): [number, number][] {
  const moves: [number, number][] = []
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++)
      if (reversiFlips(board, r, c, player).length > 0) moves.push([r, c])
  return moves
}

/** 落子并翻子，返回新棋盘（不可变）；不合法返回 null */
export function reversiApplyMove(board: RevBoard, r: number, c: number, player: number): RevBoard | null {
  const flips = reversiFlips(board, r, c, player)
  if (flips.length === 0) return null
  const next = board.map((row) => [...row])
  next[r][c] = player
  for (const [fr, fc] of flips) next[fr][fc] = player
  return next
}

/** 黑白棋子计数 */
export function reversiCount(board: RevBoard): { black: number; white: number; empty: number } {
  let black = 0
  let white = 0
  let empty = 0
  for (const row of board)
    for (const v of row) {
      if (v === REV_BLACK) black++
      else if (v === REV_WHITE) white++
      else empty++
    }
  return { black, white, empty }
}

/** 位置权重：角最值钱，角旁（C 位 / X 位）危险 */
export const REVERSI_WEIGHTS: number[][] = [
  [120, -20, 20, 5, 5, 20, -20, 120],
  [-20, -40, -5, -5, -5, -5, -40, -20],
  [20, -5, 15, 3, 3, 15, -5, 20],
  [5, -5, 3, 3, 3, 3, -5, 5],
  [5, -5, 3, 3, 3, 3, -5, 5],
  [20, -5, 15, 3, 3, 15, -5, 20],
  [-20, -40, -5, -5, -5, -5, -40, -20],
  [120, -20, 20, 5, 5, 20, -20, 120],
]

/**
 * 局面评估（player 视角，越大越好）：
 * 位置权重差（角位最值钱）+ 行动力差；残局空格少时子数权重上升。
 */
export function reversiEvaluate(board: RevBoard, player: number): number {
  const opp = player === REV_BLACK ? REV_WHITE : REV_BLACK
  let pos = 0
  let discs = 0
  let empty = 0
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const v = board[r][c]
      if (v === player) {
        pos += REVERSI_WEIGHTS[r][c]
        discs++
      } else if (v === opp) {
        pos -= REVERSI_WEIGHTS[r][c]
        discs--
      } else {
        empty++
      }
    }
  }
  const mobility = reversiLegalMoves(board, player).length - reversiLegalMoves(board, opp).length
  const discWeight = empty <= 10 ? 12 : 1
  return pos + mobility * 10 + discs * discWeight
}

/**
 * AI 选步：贪心评估落子后的局面（位置权重含角位 + 行动力 + 残局子数），
 * 让对方无步可走额外加分。无合法步返回 null。
 */
export function reversiBestMove(board: RevBoard, player: number): [number, number] | null {
  const moves = reversiLegalMoves(board, player)
  if (moves.length === 0) return null
  const opp = player === REV_BLACK ? REV_WHITE : REV_BLACK
  let best: [number, number] = moves[0]
  let bestScore = -Infinity
  for (const [r, c] of moves) {
    const next = reversiApplyMove(board, r, c, player) as RevBoard
    const oppMoves = reversiLegalMoves(next, opp).length
    const score = reversiEvaluate(next, player) + (oppMoves === 0 ? 200 : 0)
    if (score > bestScore) {
      bestScore = score
      best = [r, c]
    }
  }
  return best
}

/** 记忆配对：生成 pairs 对洗好的牌面编号（0..pairs-1 各两张） */
export function memoryDeck(pairs: number): number[] {
  const deck: number[] = []
  for (let i = 0; i < pairs; i++) deck.push(i, i)
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = deck[i]
    deck[i] = deck[j]
    deck[j] = t
  }
  return deck
}

/** 记忆配对：两张牌是否同图案 */
export function memoryIsMatch(deck: number[], a: number, b: number): boolean {
  return a !== b && deck[a] === deck[b]
}

// ============================================================
// 猜数字
// ============================================================

type GuessRecord = { guess: number; hint: GuessHint; lo: number; hi: number }

export function GuessNumGame({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [target, setTarget] = useState(() => 1 + Math.floor(Math.random() * 100))
  const [input, setInput] = useState("")
  const [history, setHistory] = useState<GuessRecord[]>([])
  const [lo, setLo] = useState(1)
  const [hi, setHi] = useState(100)
  const [won, setWon] = useState(false)
  const [msg, setMsg] = useState<"" | "range" | "dup">("")
  const [newRecord, setNewRecord] = useState(false)
  const [best, setBest] = useSavedState("best.guessnum", 0)
  const submitGuardRef = useRef<any>(null)

  const attempts = history.length
  const stars = attempts <= 4 ? "★ ★ ★" : attempts <= 7 ? "★ ★ ☆" : "★ ☆ ☆"

  function restart() {
    setTarget(1 + Math.floor(Math.random() * 100))
    setInput("")
    setHistory([])
    setLo(1)
    setHi(100)
    setWon(false)
    setMsg("")
    setNewRecord(false)
    submitGuardRef.current = null
    feedback("flip")
  }

  function pressKey(key: string) {
    if (won) return
    setMsg("")
    if (key === "clear") {
      setInput("")
      feedback("tap")
    } else if (key === "back") {
      setInput(input.slice(0, -1))
      feedback("tap")
    } else if (input.length < 3) {
      // 不允许前导 0 堆叠：当前是 "0" 时直接替换
      setInput(input === "0" ? key : input + key)
      feedback("tap")
    }
  }

  function submit() {
    if (won || input === "") return
    const guess = parseInt(input, 10)
    if (isNaN(guess) || guess < 1 || guess > 100) {
      setMsg("range")
      feedback("error")
      return
    }
    if (history.some((h) => h.guess === guess)) {
      setMsg("dup")
      feedback("error")
      return
    }
    // 连点防重复结算：同一份 history 只提交一次（重渲染后 history 是新数组）
    if (submitGuardRef.current === history) return
    submitGuardRef.current = history
    const hint = guessHint(target, guess)
    const [nlo, nhi] = guessNarrowRange(lo, hi, guess, hint)
    const nextHistory = [...history, { guess, hint, lo: nlo, hi: nhi }]
    setHistory(nextHistory)
    setLo(nlo)
    setHi(nhi)
    setInput("")
    setMsg("")
    if (hint === "hit") {
      setWon(true)
      // 平纪录不算新纪录（旧写法 attempts<=best 会误报）
      const isRecord = best === 0 || nextHistory.length < best
      setNewRecord(isRecord)
      if (isRecord) setBest(nextHistory.length)
      feedback("win")
    } else {
      feedback("pop")
    }
  }

  const keyLabel = (key: string) =>
    key === "clear" ? L("清除", "清除", "Clear") : key === "back" ? "⌫" : key

  const keyCell = (key: string, cellW: number) => (
    <VStack
      key={key}
      overlay={<HitLayer radius={16} action={() => pressKey(key)} />}
      frame={{ width: cellW, height: 54 }}
      background={{ style: pal.chip, shape: { type: "rect", cornerRadius: 16 } }}
      glassEffect={{ glass: UIGlass.regular().interactive(), shape: { type: "rect", cornerRadius: 16 } } as any}
    >
      {/* 子内容铺满 frame，否则 overlay 点击层只覆盖中间文字（真机实测） */}
      <VStack frame={{ width: cellW, height: 54 }}>
        <Text
          font={key === "clear" ? 16 : 22}
          fontWeight="semibold"
          foregroundStyle={won ? pal.faint : pal.text}
          lineLimit={1}
        >
          {keyLabel(key)}
        </Text>
      </VStack>
    </VStack>
  )

  const hintText = (h: GuessHint) =>
    h === "hit"
      ? L("猜中了", "猜中了", "Got it")
      : h === "high"
        ? L("大了 ↓", "大了 ↓", "Too high ↓")
        : L("小了 ↑", "小了 ↑", "Too low ↑")

  return (
    <Screen pal={pal} title={L("猜数字", "猜數字", "Guess the Number")} onBack={onBack}>
      <GlassCard pal={pal}>
        <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
          <Text font={15} fontWeight="semibold" foregroundStyle={pal.text} lineLimit={1}>
            {L(`已猜 ${attempts} 次`, `已猜 ${attempts} 次`, `Guesses ${attempts}`)}
          </Text>
          <Spacer />
          <Text font={15} fontWeight="semibold" foregroundStyle={pal.sub} lineLimit={1}>
            {best > 0
              ? L(`最少 ${best} 次`, `最少 ${best} 次`, `Best ${best}`)
              : L("暂无纪录", "暫無紀錄", "No record yet")}
          </Text>
        </HStack>

        <VStack spacing={4} frame={{ maxWidth: "infinity" }}>
          <Text font={13} foregroundStyle={pal.sub} lineLimit={1} multilineTextAlignment="center" frame={{ maxWidth: "infinity" }}>
            {won
              ? L("答案就是", "答案就是", "The number was")
              : L("心里想的数在", "心裡想的數在", "The number is between")}
          </Text>
          <Text
            font={40}
            fontWeight="bold"
            foregroundStyle={TOOL_COLORS.guessnum[0]}
            lineLimit={1}
            multilineTextAlignment="center"
            frame={{ maxWidth: "infinity" }}
          >
            {won ? String(target) : `${lo} – ${hi}`}
          </Text>
          <Text
            font={30}
            fontWeight="bold"
            foregroundStyle={input ? pal.text : pal.faint}
            lineLimit={1}
            multilineTextAlignment="center"
            frame={{ maxWidth: "infinity", height: 40 }}
          >
            {input || "?"}
          </Text>
        </VStack>

        {msg ? (
          <Text font={14} fontWeight="semibold" foregroundStyle="#E5484D" lineLimit={1} multilineTextAlignment="center" frame={{ maxWidth: "infinity" }}>
            {msg === "range"
              ? L("请输入 1–100 的数字", "請輸入 1–100 的數字", "Enter a number from 1 to 100")
              : L("这个数已经猜过了", "這個數已經猜過了", "You already guessed that")}
          </Text>
        ) : null}

        {/* GeometryReader 不支持 frame（官方文档），高度必须由外层 VStack 定死，否则 ScrollView 里塌成 0 重叠 */}
        <VStack frame={{ maxWidth: "infinity", height: 246 }}>
        <GeometryReader>
          {(proxy) => {
            const cellW = Math.floor((proxy.size.width - 20) / 3)
            const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "back"]
            return (
              <VStack spacing={10} frame={{ maxWidth: "infinity", height: 246 }}>
                {[0, 1, 2, 3].map((row) => (
                  <HStack key={row} spacing={10} frame={{ maxWidth: "infinity" }}>
                    {[0, 1, 2].map((col) => keyCell(keys[row * 3 + col], cellW))}
                  </HStack>
                ))}
              </VStack>
            )
          }}
        </GeometryReader>
        </VStack>

        <PrimaryButton
          pal={pal}
          title={L("猜！", "猜！", "Guess!")}
          action={submit}
          disabled={won || input === ""}
        />
        <Hint
          pal={pal}
          text={L(
            "我想了一个 1–100 的数字，猜猜看，每次会告诉你大了还是小了。",
            "我想了一個 1–100 的數字，猜猜看，每次會告訴你大了還是小了。",
            "I'm thinking of a number from 1 to 100. I'll tell you if you're high or low."
          )}
        />
      </GlassCard>

      {won ? (
        <ResultBanner
          pal={pal}
          text={L(`猜中了！${stars}`, `猜中了！${stars}`, `You got it! ${stars}`)}
          sub={
            newRecord
              ? L(`用了 ${attempts} 次，新纪录！`, `用了 ${attempts} 次，新紀錄！`, `${attempts} guesses — new record!`)
              : L(`用了 ${attempts} 次猜中 ${target}`, `用了 ${attempts} 次猜中 ${target}`, `Found ${target} in ${attempts} guesses`)
          }
        />
      ) : null}

      <PrimaryButton pal={pal} title={L("换一个数", "換一個數", "New number")} action={restart} />

      {history.length > 0 ? (
        <GlassCard pal={pal}>
          <Text font={15} fontWeight="semibold" foregroundStyle={pal.text} lineLimit={1}>
            {L("猜测记录", "猜測紀錄", "History")}
          </Text>
          <VStack spacing={8} frame={{ maxWidth: "infinity" }}>
            {[...history].reverse().map((h, i) => (
              <HStack
                key={history.length - i}
                alignment="center"
                frame={{ maxWidth: "infinity" }}
                padding={{ horizontal: 14, vertical: 10 }}
                background={{ style: pal.chip, shape: { type: "rect", cornerRadius: 14 } }}
              >
                <Text font={14} foregroundStyle={pal.sub} lineLimit={1} frame={{ width: 44 }}>
                  {`#${history.length - i}`}
                </Text>
                <Text font={18} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1} frame={{ width: 52 }}>
                  {String(h.guess)}
                </Text>
                <Text
                  font={15}
                  fontWeight="semibold"
                  foregroundStyle={h.hint === "hit" ? "#2FBF9B" : TOOL_COLORS.guessnum[0]}
                  lineLimit={1}
                >
                  {hintText(h.hint)}
                </Text>
                <Spacer />
                <Text font={13} foregroundStyle={pal.sub} lineLimit={1}>
                  {h.hint === "hit" ? "" : `${h.lo} – ${h.hi}`}
                </Text>
              </HStack>
            ))}
          </VStack>
        </GlassCard>
      ) : null}
    </Screen>
  )
}

// ============================================================
// 黑白棋
// ============================================================

export function ReversiGame({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [mode, setMode] = useSavedState<string>("mode.reversi", "ai")
  const [board, setBoard] = useState<RevBoard>(() => reversiInitialBoard())
  const [turn, setTurn] = useState(REV_BLACK)
  const [last, setLast] = useState<[number, number] | null>(null)
  const [passed, setPassed] = useState(0) // 刚被跳过的玩家，0=无
  const [score, setScore] = useSavedState("score.reversi", { black: 0, white: 0, draw: 0 })
  const recordedRef = useRef(false)
  const tapGuardRef = useRef<any>(null)
  const lastErrorRef = useRef(0)

  const counts = reversiCount(board)
  const legal = reversiLegalMoves(board, turn)
  const over = legal.length === 0 && reversiLegalMoves(board, turn === REV_BLACK ? REV_WHITE : REV_BLACK).length === 0
  const legalSet = new Set(legal.map(([r, c]) => r * 8 + c))
  const aiThinking = mode === "ai" && turn === REV_WHITE && !over

  function restart(nextMode?: string) {
    if (nextMode) setMode(nextMode)
    setBoard(reversiInitialBoard())
    setTurn(REV_BLACK)
    setLast(null)
    setPassed(0)
    recordedRef.current = false
    tapGuardRef.current = null
    feedback("flip")
  }

  function doMove(b: RevBoard, player: number, r: number, c: number) {
    const next = reversiApplyMove(b, r, c, player)
    if (!next) return
    const opp = player === REV_BLACK ? REV_WHITE : REV_BLACK
    setBoard(next)
    setLast([r, c])
    if (reversiLegalMoves(next, opp).length > 0) {
      setTurn(opp)
      setPassed(0)
    } else if (reversiLegalMoves(next, player).length > 0) {
      // 对方无合法步，自动跳过，还是当前玩家落子
      setTurn(player)
      setPassed(opp)
      feedback("pop")
      return
    } else {
      setTurn(opp)
      setPassed(0)
      const cnt = reversiCount(next)
      // 人机模式电脑赢播失败音，不播胜利音
      feedback(cnt.black === cnt.white ? "pop" : mode === "ai" && cnt.white > cnt.black ? "boom" : "win")
      return
    }
    feedback("pop")
  }

  // AI 落子（白棋），延迟一拍让玩家看清局面
  useEffect(() => {
    if (!aiThinking) return
    const timer = setTimeout(() => {
      const move = reversiBestMove(board, REV_WHITE)
      if (move) doMove(board, REV_WHITE, move[0], move[1])
    }, 600)
    return () => clearTimeout(timer)
  }, [aiThinking, board])

  // 终局记比分（每局只记一次）
  useEffect(() => {
    if (!over || recordedRef.current) return
    recordedRef.current = true
    setScore({
      black: score.black + (counts.black > counts.white ? 1 : 0),
      white: score.white + (counts.white > counts.black ? 1 : 0),
      draw: score.draw + (counts.black === counts.white ? 1 : 0),
    })
  }, [over])

  function tap(r: number, c: number) {
    if (over || aiThinking) return
    if (!legalSet.has(r * 8 + c)) {
      // 非法空位错误音节流，防连点刷屏
      const now = Date.now()
      if (board[r][c] === 0 && now - lastErrorRef.current > 500) {
        lastErrorRef.current = now
        feedback("error")
      }
      return
    }
    // 连点防覆盖：同一份 board 只落一子（落子重渲染后 board 是新数组）
    if (tapGuardRef.current === board) return
    tapGuardRef.current = board
    doMove(board, turn, r, c)
  }

  const playerName = (p: number) =>
    mode === "ai"
      ? p === REV_BLACK
        ? L("你（黑）", "你（黑）", "You (black)")
        : L("电脑（白）", "電腦（白）", "CPU (white)")
      : p === REV_BLACK
        ? L("黑棋", "黑棋", "Black")
        : L("白棋", "白棋", "White")

  const disc = (p: number, size: number, isLast: boolean) => (
    <ZStack frame={{ width: size, height: size }}>
      {isLast ? (
        <VStack
          frame={{ width: size, height: size }}
          background={{ style: pal.accent, shape: "circle" }}
        />
      ) : null}
      <VStack
        frame={{ width: isLast ? size - 6 : size, height: isLast ? size - 6 : size }}
        background={{
          style: p === REV_BLACK ? "#1C1C22" : "#FFFFFF",
          shape: "circle",
        }}
        shadow={{ color: "rgba(0,0,0,0.35)", radius: 3, x: 0, y: 2 }}
      />
    </ZStack>
  )

  const cellView = (r: number, c: number, cell: number) => {
    const v = board[r][c]
    const isLegal = legalSet.has(r * 8 + c) && !aiThinking && !over
    const isLast = last !== null && last[0] === r && last[1] === c
    return (
      <VStack
        key={c}
        overlay={<HitLayer radius={6} action={() => tap(r, c)} />}
        frame={{ width: cell, height: cell }}
        background={{
          style: (r + c) % 2 === 0 ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.10)",
          shape: { type: "rect", cornerRadius: 6 },
        }}
      >
        {/* 子内容铺满格子，否则 overlay 点击层只覆盖棋子/小圆点大小（真机实测） */}
        <VStack frame={{ width: cell, height: cell }}>
          {v !== 0 ? (
            disc(v, cell - 8, isLast)
          ) : isLegal ? (
            <VStack
              frame={{ width: 11, height: 11 }}
              background={{ style: "rgba(255,255,255,0.55)", shape: "circle" }}
            />
          ) : (
            <Text font={10} foregroundStyle="rgba(0,0,0,0)" lineLimit={1}>
              ·
            </Text>
          )}
        </VStack>
      </VStack>
    )
  }

  const turnText = over
    ? counts.black === counts.white
      ? L("平局！", "平局！", "It's a draw!")
      : counts.black > counts.white
        ? L(`${playerName(REV_BLACK)} 赢了`, `${playerName(REV_BLACK)} 贏了`, `${playerName(REV_BLACK)} wins`)
        : L(`${playerName(REV_WHITE)} 赢了`, `${playerName(REV_WHITE)} 贏了`, `${playerName(REV_WHITE)} wins`)
    : aiThinking
      ? L("电脑思考中…", "電腦思考中…", "CPU is thinking…")
      : L(`轮到${playerName(turn)}`, `輪到${playerName(turn)}`, `${playerName(turn)} to move`)

  return (
    <Screen pal={pal} title={L("黑白棋", "黑白棋", "Reversi")} onBack={onBack}>
      <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
        <Chip pal={pal} title={L("人机对战", "人機對戰", "Vs CPU")} selected={mode === "ai"} action={() => mode !== "ai" && restart("ai")} />
        <Chip pal={pal} title={L("双人对战", "雙人對戰", "2 players")} selected={mode === "duo"} action={() => mode !== "duo" && restart("duo")} />
        <Spacer />
      </HStack>

      <GlassCard pal={pal} padding={14}>
        <HStack alignment="center" frame={{ maxWidth: "infinity" }} padding={{ horizontal: 4 }}>
          <HStack spacing={8} alignment="center">
            {disc(REV_BLACK, 22, false)}
            <Text font={20} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1}>
              {String(counts.black)}
            </Text>
          </HStack>
          <Spacer />
          <Text font={15} fontWeight="semibold" foregroundStyle={pal.sub} lineLimit={1}>
            {turnText}
          </Text>
          <Spacer />
          <HStack spacing={8} alignment="center">
            <Text font={20} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1}>
              {String(counts.white)}
            </Text>
            {disc(REV_WHITE, 22, false)}
          </HStack>
        </HStack>

        <VStack frame={{ maxWidth: "infinity", height: 384 }}>
        <GeometryReader>
          {(proxy) => {
            const cell = Math.floor((proxy.size.width - 26) / 8)
            const boardW = cell * 8 + 14
            return (
              <HStack frame={{ maxWidth: "infinity", height: 384 }}>
                <Spacer />
                <VStack
                  spacing={2}
                  padding={6}
                  frame={{ width: boardW + 12, height: boardW + 12 }}
                  background={{
                    style: {
                      gradient: [
                        { color: TOOL_COLORS.reversi[1], location: 0 },
                        { color: TOOL_COLORS.reversi[0], location: 1 },
                      ],
                      startPoint: { x: 0, y: 0 },
                      endPoint: { x: 1, y: 1 },
                    } as any,
                    shape: { type: "rect", cornerRadius: 18 },
                  }}
                >
                  {[0, 1, 2, 3, 4, 5, 6, 7].map((r) => (
                    <HStack key={r} spacing={2}>
                      {[0, 1, 2, 3, 4, 5, 6, 7].map((c) => cellView(r, c, cell))}
                    </HStack>
                  ))}
                </VStack>
                <Spacer />
              </HStack>
            )
          }}
        </GeometryReader>
        </VStack>

        {passed !== 0 && !over ? (
          <Text font={14} fontWeight="semibold" foregroundStyle={pal.accent} lineLimit={1} multilineTextAlignment="center" frame={{ maxWidth: "infinity" }}>
            {L(
              `${playerName(passed)} 无处可下，跳过一手`,
              `${playerName(passed)} 無處可下，跳過一手`,
              `${playerName(passed)} has no move and passes`
            )}
          </Text>
        ) : null}

        <Hint
          pal={pal}
          text={L(
            "点亮点处落子，夹住对方的棋子就会翻成你的颜色。终局时棋子多的一方赢。",
            "點亮點處落子，夾住對方的棋子就會翻成你的顏色。終局時棋子多的一方贏。",
            "Tap a dotted square. Sandwich enemy discs to flip them. Most discs at the end wins."
          )}
        />
      </GlassCard>

      {over ? (
        <ResultBanner
          pal={pal}
          text={turnText}
          sub={L(
            `黑 ${counts.black} : ${counts.white} 白`,
            `黑 ${counts.black} : ${counts.white} 白`,
            `Black ${counts.black} : ${counts.white} White`
          )}
        />
      ) : null}

      <Hint
        pal={pal}
        text={L(
          `累计战绩：黑胜 ${score.black} · 白胜 ${score.white} · 平 ${score.draw}`,
          `累計戰績：黑勝 ${score.black} · 白勝 ${score.white} · 平 ${score.draw}`,
          `Record: black ${score.black} · white ${score.white} · draws ${score.draw}`
        )}
      />
      <PrimaryButton pal={pal} title={L("重新开始", "重新開始", "Restart")} action={() => restart()} />
    </Screen>
  )
}

// ============================================================
// 记忆配对
// ============================================================

const MEMORY_COLORS = [
  "#E5484D", "#F5B83D", "#2FBF9B", "#5B8CFF", "#9B5CFF",
  "#FF7A59", "#12B5C9", "#E84C9F", "#7AC74F", "#8A6D3B",
]

type Ctx = any

/** 在 100x100 坐标系里画第 kind 种几何图案（原创） */
function drawMemorySymbol(ctx: Ctx, kind: number, color: string, cutColor: string) {
  ctx.fillStyle = color
  ctx.strokeStyle = color
  switch (kind % 10) {
    case 0: // 圆
      ctx.beginPath()
      ctx.arc(50, 50, 26, 0, Math.PI * 2)
      ctx.fill()
      break
    case 1: // 三角
      ctx.beginPath()
      ctx.moveTo(50, 24)
      ctx.lineTo(76, 72)
      ctx.lineTo(24, 72)
      ctx.closePath()
      ctx.fill()
      break
    case 2: // 方
      ctx.beginPath()
      ctx.moveTo(26, 26)
      ctx.lineTo(74, 26)
      ctx.lineTo(74, 74)
      ctx.lineTo(26, 74)
      ctx.closePath()
      ctx.fill()
      break
    case 3: // 菱形
      ctx.beginPath()
      ctx.moveTo(50, 20)
      ctx.lineTo(76, 50)
      ctx.lineTo(50, 80)
      ctx.lineTo(24, 50)
      ctx.closePath()
      ctx.fill()
      break
    case 4: { // 星
      ctx.beginPath()
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? 30 : 13
        const a = -Math.PI / 2 + (i * Math.PI) / 5
        const x = 50 + rad * Math.cos(a)
        const y = 50 + rad * Math.sin(a)
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.closePath()
      ctx.fill()
      break
    }
    case 5: // 心（二次曲线拼）
      ctx.beginPath()
      ctx.moveTo(50, 78)
      ctx.quadraticCurveTo(20, 58, 26, 38)
      ctx.quadraticCurveTo(30, 24, 44, 27)
      ctx.quadraticCurveTo(50, 29, 50, 37)
      ctx.quadraticCurveTo(50, 29, 56, 27)
      ctx.quadraticCurveTo(70, 24, 74, 38)
      ctx.quadraticCurveTo(80, 58, 50, 78)
      ctx.fill()
      break
    case 6: // 十字（单条轮廓路径）
      ctx.beginPath()
      ctx.moveTo(41, 22)
      ctx.lineTo(59, 22)
      ctx.lineTo(59, 41)
      ctx.lineTo(78, 41)
      ctx.lineTo(78, 59)
      ctx.lineTo(59, 59)
      ctx.lineTo(59, 78)
      ctx.lineTo(41, 78)
      ctx.lineTo(41, 59)
      ctx.lineTo(22, 59)
      ctx.lineTo(22, 41)
      ctx.lineTo(41, 41)
      ctx.closePath()
      ctx.fill()
      break
    case 7: // 圆环
      ctx.lineWidth = 13
      ctx.beginPath()
      ctx.arc(50, 50, 22, 0, Math.PI * 2)
      ctx.stroke()
      break
    case 8: // 月牙（大圆挖小圆）
      ctx.beginPath()
      ctx.arc(46, 50, 27, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = cutColor
      ctx.beginPath()
      ctx.arc(62, 40, 22, 0, Math.PI * 2)
      ctx.fill()
      break
    default: { // 六边形
      ctx.beginPath()
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 2
        const x = 50 + 28 * Math.cos(a)
        const y = 50 + 28 * Math.sin(a)
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.closePath()
      ctx.fill()
      break
    }
  }
}

/** 牌背花纹：小菱形点阵 */
function drawCardBack(ctx: Ctx) {
  ctx.fillStyle = "rgba(255,255,255,0.5)"
  for (const y of [28, 50, 72]) {
    for (const x of [28, 50, 72]) {
      ctx.beginPath()
      ctx.moveTo(x, y - 7)
      ctx.lineTo(x + 7, y)
      ctx.lineTo(x, y + 7)
      ctx.lineTo(x - 7, y)
      ctx.closePath()
      ctx.fill()
    }
  }
}

export function MemoryGame({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [pairs, setPairs] = useState(8)
  const [deck, setDeck] = useState<number[]>(() => memoryDeck(8))
  const [open, setOpen] = useState<number[]>([])
  const [matched, setMatched] = useState<number[]>([])
  const [steps, setSteps] = useState(0)
  const [seconds, setSeconds] = useState(0)
  const [started, setStarted] = useState(false)
  const [locked, setLocked] = useState(false)
  const [best8, setBest8] = useSavedState("best.memory8", { steps: 0, seconds: 0 })
  const [best10, setBest10] = useSavedState("best.memory10", { steps: 0, seconds: 0 })
  const flipTimerRef = useRef<any>(null)
  const tapGuardRef = useRef<any>(null)

  const cols = pairs === 8 ? 4 : 5
  const rows = 4
  const won = matched.length === pairs * 2
  const best = pairs === 8 ? best8 : best10

  // 计时：翻开第一张开始，全部配对停表；卸载清理
  useEffect(() => {
    if (!started || won) return
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [started, won])

  useEffect(() => {
    return () => {
      if (flipTimerRef.current) clearTimeout(flipTimerRef.current)
    }
  }, [])

  function restart(nextPairs?: number) {
    const p = nextPairs ?? pairs
    if (flipTimerRef.current) clearTimeout(flipTimerRef.current)
    setPairs(p)
    setDeck(memoryDeck(p))
    setOpen([])
    setMatched([])
    setSteps(0)
    setSeconds(0)
    setStarted(false)
    setLocked(false)
    tapGuardRef.current = null
    feedback("flip")
  }

  function tap(index: number) {
    if (locked || won || matched.includes(index) || open.includes(index)) return
    // 连点防丢牌：同一份 open 只处理一次点击（重渲染后 open 是新数组）
    if (tapGuardRef.current === open) return
    tapGuardRef.current = open
    if (!started) setStarted(true)
    const nextOpen = [...open, index]
    setOpen(nextOpen)
    if (nextOpen.length < 2) {
      feedback("flip")
      return
    }
    const nextSteps = steps + 1
    setSteps(nextSteps)
    const [a, b] = nextOpen
    if (memoryIsMatch(deck, a, b)) {
      const nextMatched = [...matched, a, b]
      setMatched(nextMatched)
      setOpen([])
      if (nextMatched.length === pairs * 2) {
        const curBest = pairs === 8 ? best8 : best10
        if (
          curBest.steps === 0 ||
          nextSteps < curBest.steps ||
          (nextSteps === curBest.steps && seconds < curBest.seconds)
        ) {
          const record = { steps: nextSteps, seconds }
          if (pairs === 8) setBest8(record)
          else setBest10(record)
        }
        feedback("win")
      } else {
        feedback("pop")
      }
    } else {
      setLocked(true)
      feedback("error")
      flipTimerRef.current = setTimeout(() => {
        setOpen([])
        setLocked(false)
      }, 800)
    }
  }

  const cellView = (index: number, cellW: number, cellH: number) => {
    const isMatched = matched.includes(index)
    const isOpen = isMatched || open.includes(index)
    const kind = deck[index]
    const faceBg = isMatched ? "rgba(47,191,155,0.25)" : "#FFFFFF"
    return (
      <VStack
        key={index}
        overlay={<HitLayer radius={14} action={() => tap(index)} />}
        frame={{ width: cellW, height: cellH }}
        background={{
          style: isOpen
            ? faceBg
            : {
                gradient: [
                  { color: TOOL_COLORS.memory[1], location: 0 },
                  { color: TOOL_COLORS.memory[0], location: 1 },
                ],
                startPoint: { x: 0, y: 0 },
                endPoint: { x: 1, y: 1 },
              } as any,
          shape: { type: "rect", cornerRadius: 14 },
        }}
        glassEffect={
          isOpen
            ? undefined
            : ({ glass: UIGlass.regular().interactive(), shape: { type: "rect", cornerRadius: 14 } } as any)
        }
        opacity={isMatched ? 0.75 : 1}
      >
        <Canvas
          frame={{ width: cellW, height: cellH }}
          opaque={false}
          draw={(ctx: Ctx, sz: any) => {
            const s = Math.min(sz.width, sz.height) / 100
            ctx.save()
            ctx.translate((sz.width - 100 * s) / 2, (sz.height - 100 * s) / 2)
            ctx.scale(s, s)
            if (isOpen) drawMemorySymbol(ctx, kind, MEMORY_COLORS[kind % 10], faceBg)
            else drawCardBack(ctx)
            ctx.restore()
          }}
        />
      </VStack>
    )
  }

  return (
    <Screen pal={pal} title={L("记忆配对", "記憶配對", "Memory Match")} onBack={onBack}>
      <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
        <Chip
          pal={pal}
          title={L("简单 4×4", "簡單 4×4", "Easy 4×4")}
          selected={pairs === 8}
          action={() => pairs !== 8 && restart(8)}
        />
        <Chip
          pal={pal}
          title={L("进阶 5×4", "進階 5×4", "Hard 5×4")}
          selected={pairs === 10}
          action={() => pairs !== 10 && restart(10)}
        />
        <Spacer />
      </HStack>

      <GlassCard pal={pal} padding={14}>
        <HStack alignment="center" frame={{ maxWidth: "infinity" }} padding={{ horizontal: 4 }}>
          <Text font={15} fontWeight="semibold" foregroundStyle={pal.text} lineLimit={1}>
            {L(`步数 ${steps}`, `步數 ${steps}`, `Moves ${steps}`)}
          </Text>
          <Spacer />
          <Text font={15} fontWeight="semibold" foregroundStyle={pal.text} lineLimit={1}>
            {fmtTime(seconds)}
          </Text>
          <Spacer />
          <Text font={15} fontWeight="semibold" foregroundStyle={pal.sub} lineLimit={1}>
            {L(
              `已配对 ${matched.length / 2}/${pairs}`,
              `已配對 ${matched.length / 2}/${pairs}`,
              `Pairs ${matched.length / 2}/${pairs}`
            )}
          </Text>
        </HStack>

        <VStack frame={{ maxWidth: "infinity", height: pairs === 8 ? 424 : 360 }}>
        <GeometryReader>
          {(proxy) => {
            const cellW = Math.floor((proxy.size.width - (cols - 1) * 8) / cols)
            const cellH = Math.floor(cellW * 1.18)
            const boardH = rows * cellH + (rows - 1) * 8
            return (
              <VStack spacing={8} frame={{ maxWidth: "infinity", height: boardH }}>
                {[0, 1, 2, 3].map((row) => (
                  <HStack key={row} spacing={8} frame={{ maxWidth: "infinity" }}>
                    {Array.from({ length: cols }, (_, col) => cellView(row * cols + col, cellW, cellH))}
                  </HStack>
                ))}
              </VStack>
            )
          }}
        </GeometryReader>
        </VStack>

        <Hint
          pal={pal}
          text={
            best.steps > 0
              ? L(
                  `最佳纪录：${best.steps} 步 · ${fmtTime(best.seconds)}`,
                  `最佳紀錄：${best.steps} 步 · ${fmtTime(best.seconds)}`,
                  `Best: ${best.steps} moves · ${fmtTime(best.seconds)}`
                )
              : L("翻开两张，图案相同就配对成功。", "翻開兩張，圖案相同就配對成功。", "Flip two cards and match the symbols.")
          }
        />
      </GlassCard>

      {won ? (
        <ResultBanner
          pal={pal}
          text={L("全部配对成功！", "全部配對成功！", "All pairs matched!")}
          sub={L(
            `${steps} 步 · 用时 ${fmtTime(seconds)}`,
            `${steps} 步 · 用時 ${fmtTime(seconds)}`,
            `${steps} moves · ${fmtTime(seconds)}`
          )}
        />
      ) : null}

      <PrimaryButton pal={pal} title={L("重新洗牌", "重新洗牌", "Shuffle & restart")} action={() => restart()} />
    </Screen>
  )
}
