/**
 * tools_c.tsx — 小决定玩法组 C
 * 计分板 / 比大小 / 翻牌 / 抽牌 / 谁是卧底 / 碰撞球 / 早餐铺
 * 全部文案三语（简体 / 繁體 / English），图标与牌面均为视图原创绘制。
 */

import {
  Button,
  Canvas,
  GeometryReader,
  HStack,
  Image,
  Spacer,
  Text,
  TextField,
  VStack,
  ZStack,
  useEffect,
  useRef,
  useState,
} from "scripting"

import { makeL, Palette, ToolProps } from "./theme"
import { Chip, GlassCard, Hint, HitLayer, PrimaryButton, ResultBanner, Screen, StepperRow } from "./ui"
import {
  BREAKFAST_MENU,
  PlayingCard,
  RANKS,
  SUITS,
  UNDERCOVER_WORDS,
  cardValue,
  drawCard,
  pickOne,
  randInt,
  shuffle,
} from "./logic"

type Props = ToolProps & { onBack: () => void }

/** 小号胶囊按钮（计分 +/- 等密集操作用） */
function MiniButton({
  pal,
  title,
  action,
  accent,
}: {
  pal: Palette
  title: string
  action: () => void
  accent?: boolean
}) {
  return (
      <Text
        overlay={<HitLayer radius={999} action={action} />}
        font={14}
        fontWeight="bold"
        foregroundStyle={accent ? pal.accentText : pal.text}
        lineLimit={1}
        padding={{ horizontal: 13, vertical: 8 }}
        background={{
          style: accent ? pal.accent : pal.chip,
          shape: { type: "rect", cornerRadius: 999 },
        }}
      >
        {title}
      </Text>
  )
}

function isRedSuit(suit: number): boolean {
  return suit === 1 || suit === 3
}

function cardLabel(card: PlayingCard): string {
  return RANKS[card.rank] + SUITS[card.suit]
}

/** 原创牌面：白卡 + 左上点数花色 + 中央大花色；背面为紫色菱格纹 */
function PlayingCardView({
  card,
  faceDown,
  width = 104,
  height = 148,
}: {
  card?: PlayingCard | null
  faceDown?: boolean
  width?: number
  height?: number
}) {
  if (faceDown || !card) {
    return (
      <ZStack
        frame={{ width, height }}
        background={{ style: "#6C5CE7", shape: { type: "rect", cornerRadius: 14 } }}
        shadow={{ color: "rgba(0,0,0,0.28)", radius: 10, x: 0, y: 5 }}
      >
        <VStack
          frame={{ width: Math.max(20, width - 14), height: height - 14 }}
          background={{ style: "rgba(255,255,255,0.14)", shape: { type: "rect", cornerRadius: 10 } }}
        >
          <Text font={30} fontWeight="bold" foregroundStyle="rgba(255,255,255,0.85)" lineLimit={1}>
            {"◆"}
          </Text>
          <Text font={13} fontWeight="bold" foregroundStyle="rgba(255,255,255,0.55)" lineLimit={1}>
            {"◆ ◆ ◆"}
          </Text>
        </VStack>
      </ZStack>
    )
  }
  const color = isRedSuit(card.suit) ? "#E5484D" : "#1C1C22"
  const rank = RANKS[card.rank]
  const suit = SUITS[card.suit]
  return (
    <ZStack
      frame={{ width, height }}
      background={{ style: "#FFFFFF", shape: { type: "rect", cornerRadius: 14 } }}
      shadow={{ color: "rgba(0,0,0,0.28)", radius: 10, x: 0, y: 5 }}
    >
      <VStack spacing={0} frame={{ width, height }} padding={{ horizontal: 9, vertical: 8 }} alignment="leading">
        <Text font={19} fontWeight="bold" foregroundStyle={color} lineLimit={1}>
          {rank}
        </Text>
        <Text font={15} foregroundStyle={color} lineLimit={1}>
          {suit}
        </Text>
        <Spacer />
      </VStack>
      <Text font={52} foregroundStyle={color} lineLimit={1}>
        {suit}
      </Text>
      <VStack spacing={0} frame={{ width, height }} padding={{ horizontal: 9, vertical: 8 }} alignment="trailing">
        <Spacer />
        <Text font={15} foregroundStyle={color} lineLimit={1}>
          {suit}
        </Text>
        <Text font={19} fontWeight="bold" foregroundStyle={color} lineLimit={1}>
          {rank}
        </Text>
      </VStack>
    </ZStack>
  )
}

// ============================================================
// 计分板
// ============================================================

type ScorePlayer = { name: string; score: number }
const SCORE_KEY = "xiaojueding.score.v1"

function defaultPlayers(count: number, nameOf: (i: number) => string): ScorePlayer[] {
  return Array.from({ length: count }, (_, i) => ({ name: nameOf(i), score: 0 }))
}

function loadScorePlayers(nameOf: (i: number) => string): ScorePlayer[] {
  try {
    const saved = Storage.get<ScorePlayer[]>(SCORE_KEY, { shared: false })
    if (Array.isArray(saved) && saved.length >= 2 && saved.length <= 6) {
      const clean = saved
        .filter((p) => p && typeof p.score === "number")
        .map((p, i) => ({
          name: typeof p.name === "string" && p.name.trim() ? p.name : nameOf(i),
          score: Math.round(p.score),
        }))
      if (clean.length >= 2) return clean
    }
  } catch {}
  return defaultPlayers(4, nameOf)
}

export function ScoreTool({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const nameOf = (i: number) => L(`玩家${i + 1}`, `玩家${i + 1}`, `Player ${i + 1}`)
  const [players, setPlayers] = useState<ScorePlayer[]>(() => loadScorePlayers(nameOf))

  function commit(next: ScorePlayer[]) {
    setPlayers(next)
    try {
      Storage.set(SCORE_KEY, next, { shared: false })
    } catch {}
  }

  function changeCount(count: number) {
    const next = [...players]
    while (next.length < count) next.push({ name: nameOf(next.length), score: 0 })
    commit(next.slice(0, count))
    feedback("tap")
  }

  function addScore(index: number, delta: number) {
    commit(players.map((p, i) => (i === index ? { ...p, score: p.score + delta } : p)))
    feedback(delta > 0 ? "pop" : "tap")
  }

  function clearOne(index: number) {
    commit(players.map((p, i) => (i === index ? { ...p, score: 0 } : p)))
    feedback("tap")
  }

  function rename(index: number, name: string) {
    commit(players.map((p, i) => (i === index ? { ...p, name } : p)))
  }

  const maxScore = Math.max(...players.map((p) => p.score))
  const hasLeader = players.some((p) => p.score === maxScore) && maxScore !== 0

  return (
    <Screen pal={pal} title={L("计分板", "計分板", "Scoreboard")} onBack={onBack}>
      <GlassCard pal={pal}>
        <StepperRow
          pal={pal}
          label={L("玩家人数", "玩家人數", "Players")}
          value={players.length}
          min={2}
          max={6}
          onChange={changeCount}
        />
        <Hint
          pal={pal}
          text={L(
            "名字可直接改，分数会自动保存，下次打开还在。",
            "名字可直接改，分數會自動儲存，下次打開還在。",
            "Tap a name to edit it. Scores are saved automatically."
          )}
        />
      </GlassCard>

      {players.map((player, index) => {
        const leading = hasLeader && player.score === maxScore
        return (
          <VStack
            key={index}
            spacing={12}
            padding={16}
            frame={{ maxWidth: "infinity" }}
            background={{
              style: leading ? "rgba(255,154,92,0.22)" : pal.card,
              shape: { type: "rect", cornerRadius: 24 },
            }}
            glassEffect={
              {
                glass: UIGlass.regular().tint(leading ? pal.accent : "rgba(255,255,255,0.08)"),
                shape: { type: "rect", cornerRadius: 24 },
              } as any
            }
          >
            <HStack alignment="center" spacing={10} frame={{ maxWidth: "infinity" }}>
              {leading ? (
                <Image systemName="crown.fill" font={18} fontWeight="bold" foregroundStyle={pal.accent} />
              ) : null}
              <VStack
                padding={{ horizontal: 12, vertical: 8 }}
                frame={{ width: 132 }}
                alignment="leading"
                background={{ style: pal.inputBg, shape: { type: "rect", cornerRadius: 12 } }}
              >
                <TextField
                  title=""
                  value={player.name}
                  prompt={nameOf(index)}
                  onChanged={(v: string) => rename(index, v)}
                />
              </VStack>
              <Spacer />
              <Text font={36} fontWeight="bold" foregroundStyle={leading ? pal.accent : pal.text} lineLimit={1}>
                {String(player.score)}
              </Text>
            </HStack>
            <HStack spacing={8} alignment="center" frame={{ maxWidth: "infinity" }}>
              <MiniButton pal={pal} title="−1" action={() => addScore(index, -1)} />
              <MiniButton pal={pal} title="+1" accent action={() => addScore(index, 1)} />
              <MiniButton pal={pal} title="+5" action={() => addScore(index, 5)} />
              <Spacer />
              <MiniButton pal={pal} title={L("清零", "清零", "Reset")} action={() => clearOne(index)} />
            </HStack>
          </VStack>
        )
      })}

      <PrimaryButton
        pal={pal}
        title={L("全部清零", "全部清零", "Reset all scores")}
        action={() => {
          commit(players.map((p) => ({ ...p, score: 0 })))
          feedback("pop")
        }}
      />
    </Screen>
  )
}

// ============================================================
// 比大小
// ============================================================

export function CompareTool({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [cards, setCards] = useState<[PlayingCard, PlayingCard] | null>(null)
  const [stage, setStage] = useState<"idle" | "flipping" | "done">("idle")
  const [flipTick, setFlipTick] = useState(0)
  const [wins, setWins] = useState<[number, number]>([0, 0])
  const [rounds, setRounds] = useState(0)
  const timerRef = useRef<any>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [])

  function play() {
    if (stage === "flipping") return
    const a = drawCard()
    const b = drawCard([a])
    setCards([a, b])
    setStage("flipping")
    setFlipTick(0)
    feedback("flip")
    let tick = 0
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = setInterval(() => {
      tick += 1
      setFlipTick(tick)
      if (tick >= 7) {
        if (timerRef.current) clearInterval(timerRef.current)
        timerRef.current = null
        setStage("done")
        setRounds((r) => r + 1)
        const va = cardValue(a)
        const vb = cardValue(b)
        if (va !== vb) {
          setWins((w) => (va > vb ? [w[0] + 1, w[1]] : [w[0], w[1] + 1]))
          feedback("win")
        } else {
          feedback("pop")
        }
      }
    }, 75)
  }

  const resultText = (() => {
    if (stage === "flipping") return L("翻牌中…", "翻牌中…", "Flipping…")
    if (!cards || stage !== "done") return ""
    const va = cardValue(cards[0])
    const vb = cardValue(cards[1])
    if (va === vb) return L("平局！", "平局！", "It's a tie!")
    return va > vb
      ? L("玩家 1 赢", "玩家 1 贏", "Player 1 wins")
      : L("玩家 2 赢", "玩家 2 贏", "Player 2 wins")
  })()

  // 翻牌动画：宽度按余弦收缩再展开，前半程显示牌背
  const flipScale = stage === "flipping" ? Math.max(0.12, Math.abs(Math.cos((flipTick / 7) * Math.PI))) : 1
  const showFace = stage === "done" || (stage === "flipping" && flipTick >= 4)

  const playerColumn = (index: 0 | 1) => (
    <VStack spacing={10} frame={{ maxWidth: "infinity" }}>
      <Text font={16} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1}>
        {L(`玩家 ${index + 1}`, `玩家 ${index + 1}`, `Player ${index + 1}`)}
      </Text>
      <PlayingCardView
        card={cards ? cards[index] : null}
        faceDown={!showFace}
        width={Math.round(108 * flipScale)}
        height={152}
      />
      <Text font={14} foregroundStyle={pal.sub} lineLimit={1}>
        {L(`胜 ${wins[index]} 局`, `勝 ${wins[index]} 局`, `${wins[index]} wins`)}
      </Text>
    </VStack>
  )

  return (
    <Screen pal={pal} title={L("比大小", "比大小", "High Card")} onBack={onBack}>
      <GlassCard pal={pal}>
        <HStack alignment="center" spacing={8} frame={{ maxWidth: "infinity" }}>
          {playerColumn(0)}
          <Text font={20} fontWeight="bold" foregroundStyle={pal.accent} lineLimit={1}>
            {"VS"}
          </Text>
          {playerColumn(1)}
        </HStack>
        <Hint
          pal={pal}
          text={L(
            "每人抽一张，A 最大，K 次之，2 最小；点数相同为平局。",
            "每人抽一張，A 最大，K 次之，2 最小；點數相同為平局。",
            "One card each. Ace is highest, then King down to 2. Equal ranks tie."
          )}
        />
      </GlassCard>

      {resultText ? (
        <ResultBanner
          pal={pal}
          text={resultText}
          sub={
            cards && stage === "done"
              ? `${cardLabel(cards[0])}  vs  ${cardLabel(cards[1])} · ${L(
                  `已比 ${rounds} 局`,
                  `已比 ${rounds} 局`,
                  `${rounds} rounds played`
                )}`
              : undefined
          }
        />
      ) : null}

      <PrimaryButton
        pal={pal}
        title={
          stage === "flipping"
            ? L("翻牌中…", "翻牌中…", "Flipping…")
            : rounds === 0
              ? L("开始比牌", "開始比牌", "Deal the cards")
              : L("再来一局", "再來一局", "Play again")
        }
        disabled={stage === "flipping"}
        action={play}
      />
      <HStack frame={{ maxWidth: "infinity" }}>
        <Spacer />
        <Chip
          pal={pal}
          title={L("重置比分", "重置比分", "Reset score")}
          action={() => {
            if (stage === "flipping") return
            setWins([0, 0])
            setRounds(0)
            setCards(null)
            setStage("idle")
            feedback("tap")
          }}
        />
        <Spacer />
      </HStack>
    </Screen>
  )
}

// ============================================================
// 翻牌（记忆配对）
// ============================================================

const FLIP_SYMBOLS = ["★", "♥", "♣", "♦", "●", "▲"]
const FLIP_COLORS = ["#F5B83D", "#E5484D", "#2FBF9B", "#FF7A59", "#5B8CFF", "#9B5CFF"]

function shuffledFlipDeck(): number[] {
  return shuffle([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5])
}

export function FlipCardTool({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [deck, setDeck] = useState<number[]>(() => shuffledFlipDeck())
  const [open, setOpen] = useState<number[]>([])
  const [matched, setMatched] = useState<number[]>([])
  const [steps, setSteps] = useState(0)
  const [locked, setLocked] = useState(false)
  const timerRef = useRef<any>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const won = matched.length === 12

  function restart() {
    if (timerRef.current) clearTimeout(timerRef.current)
    setDeck(shuffledFlipDeck())
    setOpen([])
    setMatched([])
    setSteps(0)
    setLocked(false)
    feedback("flip")
  }

  function tap(index: number) {
    if (locked || won || matched.includes(index) || open.includes(index)) return
    feedback("flip")
    const nextOpen = [...open, index]
    setOpen(nextOpen)
    if (nextOpen.length < 2) return
    setSteps((s) => s + 1)
    const [a, b] = nextOpen
    if (deck[a] === deck[b]) {
      const nextMatched = [...matched, a, b]
      setMatched(nextMatched)
      setOpen([])
      feedback(nextMatched.length === 12 ? "win" : "pop")
    } else {
      setLocked(true)
      timerRef.current = setTimeout(() => {
        setOpen([])
        setLocked(false)
      }, 750)
    }
  }

  const cell = (index: number, cellW: number) => {
    const isMatched = matched.includes(index)
    const isOpen = isMatched || open.includes(index)
    const symbol = deck[index]
    return (
        <VStack
          key={index}
          overlay={<HitLayer radius={16} action={() => tap(index)} />}
          frame={{ width: cellW, height: 96 }}
          background={{
            style: isMatched
              ? "rgba(47,191,155,0.28)"
              : isOpen
                ? "#FFFFFF"
                : pal.dark
                  ? "rgba(139,108,255,0.38)"
                  : "rgba(139,108,255,0.30)",
            shape: { type: "rect", cornerRadius: 16 },
          }}
          glassEffect={
            isOpen
              ? undefined
              : ({ glass: UIGlass.regular().interactive(), shape: { type: "rect", cornerRadius: 16 } } as any)
          }
        >
          <Text
            font={34}
            fontWeight="bold"
            foregroundStyle={isOpen ? FLIP_COLORS[symbol] : "rgba(255,255,255,0.75)"}
            lineLimit={1}
          >
            {isOpen ? FLIP_SYMBOLS[symbol] : "◆"}
          </Text>
        </VStack>
    )
  }

  return (
    <Screen pal={pal} title={L("翻牌", "翻牌", "Memory Match")} onBack={onBack}>
      <GlassCard pal={pal}>
        <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
          <Text font={15} fontWeight="semibold" foregroundStyle={pal.text} lineLimit={1}>
            {L(`步数 ${steps}`, `步數 ${steps}`, `Moves ${steps}`)}
          </Text>
          <Spacer />
          <Text font={15} fontWeight="semibold" foregroundStyle={pal.sub} lineLimit={1}>
            {L(`已配对 ${matched.length / 2} / 6`, `已配對 ${matched.length / 2} / 6`, `Pairs ${matched.length / 2} / 6`)}
          </Text>
        </HStack>
        <GeometryReader frame={{ maxWidth: "infinity", height: 414 }}>
          {(proxy) => {
            const cellW = Math.floor((proxy.size.width - 20) / 3)
            return (
              <VStack spacing={10} frame={{ maxWidth: "infinity", height: 414 }}>
                {[0, 1, 2, 3].map((row) => (
                  <HStack key={row} spacing={10} frame={{ maxWidth: "infinity" }}>
                    {[0, 1, 2].map((col) => cell(row * 3 + col, cellW))}
                  </HStack>
                ))}
              </VStack>
            )
          }}
        </GeometryReader>
        <Hint
          pal={pal}
          text={L(
            "翻开两张，图案相同就配对成功，不同会翻回去。",
            "翻開兩張，圖案相同就配對成功，不同會翻回去。",
            "Flip two cards. Matching symbols stay; others flip back."
          )}
        />
      </GlassCard>

      {won ? (
        <ResultBanner
          pal={pal}
          text={L("全部配对成功！", "全部配對成功！", "All pairs matched!")}
          sub={L(`一共用了 ${steps} 步`, `一共用了 ${steps} 步`, `Finished in ${steps} moves`)}
        />
      ) : null}

      <PrimaryButton pal={pal} title={L("重新洗牌", "重新洗牌", "Shuffle & restart")} action={restart} />
    </Screen>
  )
}

// ============================================================
// 抽牌
// ============================================================

function fullDeck(): PlayingCard[] {
  const deck: PlayingCard[] = []
  for (let suit = 0; suit < 4; suit++) for (let rank = 0; rank < 13; rank++) deck.push({ suit, rank })
  return shuffle(deck)
}

export function DrawCardTool({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [deck, setDeck] = useState<PlayingCard[]>(() => fullDeck())
  const [drawn, setDrawn] = useState<PlayingCard[]>([])
  const [current, setCurrent] = useState<PlayingCard | null>(null)

  function draw() {
    if (deck.length === 0) {
      feedback("error")
      return
    }
    const [card, ...rest] = deck
    setDeck(rest)
    setCurrent(card)
    setDrawn((d) => [card, ...d])
    feedback("flip")
  }

  function reshuffle() {
    setDeck(fullDeck())
    setDrawn([])
    setCurrent(null)
    feedback("spin")
  }

  return (
    <Screen pal={pal} title={L("抽牌", "抽牌", "Draw a Card")} onBack={onBack}>
      <GlassCard pal={pal}>
        <VStack spacing={12} frame={{ maxWidth: "infinity" }}>
          <PlayingCardView card={current} faceDown={!current} width={128} height={182} />
          <Text font={17} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1}>
            {current
              ? L(`抽到了 ${cardLabel(current)}`, `抽到了 ${cardLabel(current)}`, `You drew ${cardLabel(current)}`)
              : L("点下面抽一张", "點下面抽一張", "Tap below to draw")}
          </Text>
          <Text font={14} foregroundStyle={pal.sub} lineLimit={1}>
            {L(`牌堆还剩 ${deck.length} 张`, `牌堆還剩 ${deck.length} 張`, `${deck.length} cards left in the deck`)}
          </Text>
        </VStack>
      </GlassCard>

      {deck.length === 0 ? (
        <ResultBanner
          pal={pal}
          text={L("牌抽完了", "牌抽完了", "Deck finished")}
          sub={L("洗牌后可以重新开始", "洗牌後可以重新開始", "Shuffle to start over")}
        />
      ) : null}

      <PrimaryButton
        pal={pal}
        title={deck.length === 0 ? L("没有牌了", "沒有牌了", "No cards left") : L("抽一张", "抽一張", "Draw one")}
        disabled={deck.length === 0}
        action={draw}
      />
      <HStack frame={{ maxWidth: "infinity" }}>
        <Spacer />
        <Chip pal={pal} title={L("洗牌重开", "洗牌重開", "Shuffle & restart")} action={reshuffle} />
        <Spacer />
      </HStack>

      {drawn.length > 0 ? (
        <GlassCard pal={pal}>
          <Text font={15} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1}>
            {L(`已抽 ${drawn.length} 张`, `已抽 ${drawn.length} 張`, `${drawn.length} drawn`)}
          </Text>
          <HStack spacing={7} frame={{ maxWidth: "infinity" }}>
            {drawn.slice(0, 8).map((card, i) => (
              <Text
                key={i}
                font={14}
                fontWeight="bold"
                foregroundStyle={isRedSuit(card.suit) ? "#E5484D" : pal.text}
                lineLimit={1}
                padding={{ horizontal: 8, vertical: 6 }}
                background={{ style: pal.chip, shape: { type: "rect", cornerRadius: 9 } }}
              >
                {cardLabel(card)}
              </Text>
            ))}
            <Spacer />
          </HStack>
          {drawn.length > 8 ? (
            <Hint pal={pal} text={L("只显示最近 8 张", "只顯示最近 8 張", "Showing the latest 8")} />
          ) : null}
        </GlassCard>
      ) : null}
    </Screen>
  )
}

// ============================================================
// 谁是卧底
// ============================================================

export function UndercoverTool({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [playerCount, setPlayerCount] = useState(6)
  const [spyCount, setSpyCount] = useState(1)
  const [phase, setPhase] = useState<"setup" | "pass" | "discuss">("setup")
  const [pairIndex, setPairIndex] = useState(0)
  const [spyIndices, setSpyIndices] = useState<number[]>([])
  const [current, setCurrent] = useState(0)
  const [revealed, setRevealed] = useState(false)

  const maxSpies = Math.max(1, Math.min(2, Math.floor((playerCount - 1) / 2)))

  function changePlayers(count: number) {
    setPlayerCount(count)
    const cap = Math.max(1, Math.min(2, Math.floor((count - 1) / 2)))
    if (spyCount > cap) setSpyCount(cap)
  }

  function start() {
    const pair = randInt(0, UNDERCOVER_WORDS.length - 1)
    const spies = shuffle(Array.from({ length: playerCount }, (_, i) => i)).slice(0, spyCount)
    setPairIndex(pair)
    setSpyIndices(spies)
    setCurrent(0)
    setRevealed(false)
    setPhase("pass")
    feedback("pop")
  }

  const pair = UNDERCOVER_WORDS[pairIndex]
  const myWord = pair[lang][spyIndices.includes(current) ? 1 : 0]

  return (
    <Screen pal={pal} title={L("谁是卧底", "誰是臥底", "Undercover")} onBack={onBack}>
      {phase === "setup" ? (
        <>
          <GlassCard pal={pal}>
            <StepperRow
              pal={pal}
              label={L("参与人数", "參與人數", "Players")}
              value={playerCount}
              min={4}
              max={10}
              onChange={changePlayers}
            />
            <StepperRow
              pal={pal}
              label={L("卧底人数", "臥底人數", "Undercovers")}
              value={spyCount}
              min={1}
              max={maxSpies}
              onChange={setSpyCount}
            />
            <Hint
              pal={pal}
              text={L(
                "开局后轮流传手机看词：多数人拿到同一个词，卧底的词略有不同。看完轮流描述、投票找出卧底。",
                "開局後輪流傳手機看詞：多數人拿到同一個詞，臥底的詞略有不同。看完輪流描述、投票找出臥底。",
                "Pass the phone around to see your word. Most players share one word; the undercover's word is slightly different. Then describe and vote."
              )}
            />
          </GlassCard>
          <PrimaryButton pal={pal} title={L("开始发词", "開始發詞", "Start dealing words")} action={start} />
        </>
      ) : null}

      {phase === "pass" ? (
        <>
          <GlassCard pal={pal}>
            <VStack spacing={14} frame={{ maxWidth: "infinity" }} padding={{ vertical: 10 }}>
              <Text font={15} fontWeight="semibold" foregroundStyle={pal.sub} lineLimit={1}>
                {L(
                  `第 ${current + 1} / ${playerCount} 位`,
                  `第 ${current + 1} / ${playerCount} 位`,
                  `Player ${current + 1} of ${playerCount}`
                )}
              </Text>
              {revealed ? (
                <>
                  <Text font={15} foregroundStyle={pal.sub} lineLimit={1}>
                    {L("你的词是", "你的詞是", "Your word is")}
                  </Text>
                  <Text
                    font={44}
                    fontWeight="bold"
                    foregroundStyle={pal.text}
                    lineLimit={2}
                    multilineTextAlignment="center"
                    frame={{ maxWidth: "infinity" }}
                  >
                    {myWord}
                  </Text>
                  <Hint
                    pal={pal}
                    text={L("记住它，别让别人看到。", "記住它，別讓別人看到。", "Memorize it — don't let others see.")}
                  />
                </>
              ) : (
                <>
                  <Image systemName="eye.slash.fill" font={44} foregroundStyle={pal.accent} />
                  <Text
                    font={19}
                    fontWeight="bold"
                    foregroundStyle={pal.text}
                    multilineTextAlignment="center"
                    frame={{ maxWidth: "infinity" }}
                  >
                    {L(
                      `请把手机传给第 ${current + 1} 位玩家`,
                      `請把手機傳給第 ${current + 1} 位玩家`,
                      `Pass the phone to player ${current + 1}`
                    )}
                  </Text>
                  <Hint
                    pal={pal}
                    text={L("确认只有你自己在看，再点开。", "確認只有你自己在看，再點開。", "Make sure only you can see the screen.")}
                  />
                </>
              )}
            </VStack>
          </GlassCard>
          {revealed ? (
            <PrimaryButton
              pal={pal}
              title={
                current + 1 >= playerCount
                  ? L("盖住，开始讨论", "蓋住，開始討論", "Hide & start discussing")
                  : L("盖住，传给下一位", "蓋住，傳給下一位", "Hide & pass to next")
              }
              action={() => {
                feedback("tap")
                setRevealed(false)
                if (current + 1 >= playerCount) setPhase("discuss")
                else setCurrent(current + 1)
              }}
            />
          ) : (
            <PrimaryButton
              pal={pal}
              title={L("查看我的词", "查看我的詞", "Reveal my word")}
              action={() => {
                setRevealed(true)
                feedback("flip")
              }}
            />
          )}
        </>
      ) : null}

      {phase === "discuss" ? (
        <>
          <GlassCard pal={pal}>
            <VStack spacing={12} frame={{ maxWidth: "infinity" }} padding={{ vertical: 8 }}>
              <Image systemName="person.3.fill" font={40} foregroundStyle={pal.accent} />
              <Text
                font={21}
                fontWeight="bold"
                foregroundStyle={pal.text}
                multilineTextAlignment="center"
                frame={{ maxWidth: "infinity" }}
              >
                {L("开始讨论", "開始討論", "Start discussing")}
              </Text>
              <Hint
                pal={pal}
                text={L(
                  `共 ${playerCount} 人，其中 ${spyCount} 名卧底。轮流用一句话描述自己的词（不能直接说出词），然后投票淘汰最可疑的人。`,
                  `共 ${playerCount} 人，其中 ${spyCount} 名臥底。輪流用一句話描述自己的詞（不能直接說出詞），然後投票淘汰最可疑的人。`,
                  `${playerCount} players, ${spyCount} undercover. Take turns describing your word in one sentence (without saying it), then vote out the most suspicious player.`
                )}
              />
            </VStack>
          </GlassCard>
          <PrimaryButton pal={pal} title={L("重新开局（换词）", "重新開局（換詞）", "New game (new words)")} action={start} />
          <HStack frame={{ maxWidth: "infinity" }}>
            <Spacer />
            <Chip
              pal={pal}
              title={L("修改人数", "修改人數", "Change players")}
              action={() => {
                setPhase("setup")
                feedback("tap")
              }}
            />
            <Spacer />
          </HStack>
        </>
      ) : null}
    </Screen>
  )
}

// ============================================================
// 碰撞球
// ============================================================

type Ball = { x: number; y: number; vx: number; vy: number; r: number; color: string }
const BALL_COLORS = ["#FF7A59", "#5B8CFF", "#2FBF9B", "#F5B83D", "#9B5CFF", "#FF5C7A", "#00B8A9", "#FF9E4F", "#7C4DFF", "#12B76A"]
const ARENA = 300

function makeBalls(count: number): Ball[] {
  const balls: Ball[] = []
  const cols = Math.ceil(Math.sqrt(count))
  for (let i = 0; i < count; i++) {
    const r = randInt(15, 22)
    const gx = (i % cols) + 0.5
    const gy = Math.floor(i / cols) + 0.5
    const cell = ARENA / cols
    let vx = randInt(-34, 34) / 10
    let vy = randInt(-34, 34) / 10
    if (Math.abs(vx) < 1.2) vx = vx < 0 ? -1.8 : 1.8
    if (Math.abs(vy) < 1.2) vy = vy < 0 ? -1.8 : 1.8
    balls.push({
      x: Math.max(r, Math.min(ARENA - r, gx * cell + randInt(-14, 14))),
      y: Math.max(r, Math.min(ARENA - r, gy * cell + randInt(-14, 14))),
      vx,
      vy,
      r,
      color: BALL_COLORS[i % BALL_COLORS.length],
    })
  }
  return balls
}

function stepBalls(balls: Ball[]) {
  for (const b of balls) {
    b.x += b.vx
    b.y += b.vy
    if (b.x < b.r) {
      b.x = b.r
      b.vx = Math.abs(b.vx)
    } else if (b.x > ARENA - b.r) {
      b.x = ARENA - b.r
      b.vx = -Math.abs(b.vx)
    }
    if (b.y < b.r) {
      b.y = b.r
      b.vy = Math.abs(b.vy)
    } else if (b.y > ARENA - b.r) {
      b.y = ARENA - b.r
      b.vy = -Math.abs(b.vy)
    }
  }
  // 等质量弹性碰撞：交换沿连心线方向的速度分量，并把重叠分开
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i]
      const b = balls[j]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const dist = Math.sqrt(dx * dx + dy * dy)
      const minDist = a.r + b.r
      if (dist === 0 || dist >= minDist) continue
      const nx = dx / dist
      const ny = dy / dist
      const overlap = (minDist - dist) / 2
      a.x -= nx * overlap
      a.y -= ny * overlap
      b.x += nx * overlap
      b.y += ny * overlap
      const va = a.vx * nx + a.vy * ny
      const vb = b.vx * nx + b.vy * ny
      if (va - vb <= 0) continue
      a.vx += (vb - va) * nx
      a.vy += (vb - va) * ny
      b.vx += (va - vb) * nx
      b.vy += (va - vb) * ny
    }
  }
}

export function CollisionTool({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [count, setCount] = useState(8)
  const [running, setRunning] = useState(false)
  const [, setTick] = useState(0)
  const ballsRef = useRef<Ball[]>(makeBalls(8))

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => {
      stepBalls(ballsRef.current)
      setTick((t) => t + 1)
    }, 30)
    return () => clearInterval(timer)
  }, [running])

  function reset(nextCount: number) {
    ballsRef.current = makeBalls(nextCount)
    setTick((t) => t + 1)
  }

  return (
    <Screen pal={pal} title={L("碰撞球", "碰撞球", "Bouncing Balls")} onBack={onBack}>
      <GlassCard pal={pal}>
        <VStack spacing={12} frame={{ maxWidth: "infinity" }}>
          <Canvas
            frame={{ width: ARENA, height: ARENA }}
            draw={(ctx: any, size: any) => {
              const w = size?.width ?? ARENA
              const h = size?.height ?? ARENA
              const sx = w / ARENA
              const sy = h / ARENA
              ctx.fillStyle = pal.dark ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.45)"
              ctx.fillRect(0, 0, w, h)
              ctx.strokeStyle = pal.cardStroke
              ctx.lineWidth = 1.5
              ctx.strokeRect(0.75, 0.75, w - 1.5, h - 1.5)
              for (const b of ballsRef.current) {
                ctx.beginPath()
                ctx.arc(b.x * sx, b.y * sy, b.r * sx, 0, Math.PI * 2)
                ctx.fillStyle = b.color
                ctx.fill()
                // 玻璃高光
                ctx.beginPath()
                ctx.arc((b.x - b.r * 0.35) * sx, (b.y - b.r * 0.4) * sy, b.r * 0.32 * sx, 0, Math.PI * 2)
                ctx.fillStyle = "rgba(255,255,255,0.55)"
                ctx.fill()
              }
            }}
          />
          <Hint
            pal={pal}
            text={L(
              "小球会在框内弹跳并互相碰撞，纯粹解压。",
              "小球會在框內彈跳並互相碰撞，純粹解壓。",
              "Balls bounce off the walls and each other. Purely relaxing."
            )}
          />
        </VStack>
      </GlassCard>

      <GlassCard pal={pal}>
        <StepperRow
          pal={pal}
          label={L("小球数量", "小球數量", "Balls")}
          value={count}
          min={6}
          max={10}
          onChange={(v) => {
            setCount(v)
            reset(v)
            feedback("tap")
          }}
        />
      </GlassCard>

      <PrimaryButton
        pal={pal}
        title={running ? L("暂停", "暫停", "Pause") : L("开始碰撞", "開始碰撞", "Start bouncing")}
        action={() => {
          setRunning((r) => !r)
          feedback(running ? "tap" : "pop")
        }}
      />
      <HStack frame={{ maxWidth: "infinity" }}>
        <Spacer />
        <Chip
          pal={pal}
          title={L("重新撒球", "重新撒球", "Scatter again")}
          action={() => {
            reset(count)
            feedback("spin")
          }}
        />
        <Spacer />
      </HStack>
    </Screen>
  )
}

// ============================================================
// 早餐铺
// ============================================================

/** 饮品/汤水类下标，其余视为主食 */
const DRINK_INDICES = [0, 4, 7, 9, 11]

export function BreakfastTool({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [order, setOrder] = useState<number[]>([])
  const [fromCombo, setFromCombo] = useState(false)

  const total = order.reduce((sum, i) => sum + BREAKFAST_MENU[i].price, 0)

  function combo() {
    const drink = pickOne(DRINK_INDICES) as number
    const mains = shuffle(BREAKFAST_MENU.map((_, i) => i).filter((i) => !DRINK_INDICES.includes(i)))
    const mainCount = randInt(1, 2)
    setOrder(shuffle([drink, ...mains.slice(0, mainCount)]))
    setFromCombo(true)
    feedback("pop")
  }

  function toggle(index: number) {
    setFromCombo(false)
    setOrder((prev) => (prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]))
    feedback("tap")
  }

  return (
    <Screen pal={pal} title={L("早餐铺", "早餐鋪", "Breakfast Shop")} onBack={onBack}>
      <GlassCard pal={pal}>
        <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
          <Text font={16} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1}>
            {L("我的订单", "我的訂單", "My order")}
          </Text>
          <Spacer />
          <Text font={20} fontWeight="bold" foregroundStyle={pal.accent} lineLimit={1}>
            {`¥${total}`}
          </Text>
        </HStack>
        {order.length === 0 ? (
          <Hint
            pal={pal}
            text={L(
              "还没点单：让老板帮你配一单，或在下面自己挑。",
              "還沒點單：讓老闆幫你配一單，或在下面自己挑。",
              "Nothing yet — let the shop pick a combo, or choose below."
            )}
          />
        ) : (
          <VStack spacing={8} frame={{ maxWidth: "infinity" }}>
            {order.map((index) => {
              const item = BREAKFAST_MENU[index]
              return (
                <HStack key={index} alignment="center" frame={{ maxWidth: "infinity" }}>
                  <Text font={16} foregroundStyle={pal.text} lineLimit={1}>
                    {item[lang]}
                  </Text>
                  <Spacer />
                  <Text font={15} foregroundStyle={pal.sub} lineLimit={1}>
                    {`¥${item.price}`}
                  </Text>
                </HStack>
              )
            })}
            <Hint
              pal={pal}
              text={L(
                `共 ${order.length} 样，合计 ¥${total}，开吃！`,
                `共 ${order.length} 樣，合計 ¥${total}，開吃！`,
                `${order.length} items, ¥${total} total. Enjoy!`
              )}
            />
          </VStack>
        )}
      </GlassCard>

      <PrimaryButton
        pal={pal}
        title={
          fromCombo && order.length > 0
            ? L("换一单", "換一單", "Another combo")
            : L("帮我点", "幫我點", "Pick for me")
        }
        action={combo}
      />
      {order.length > 0 ? (
        <HStack frame={{ maxWidth: "infinity" }}>
          <Spacer />
          <Chip
            pal={pal}
            title={L("清空订单", "清空訂單", "Clear order")}
            action={() => {
              setOrder([])
              setFromCombo(false)
              feedback("tap")
            }}
          />
          <Spacer />
        </HStack>
      ) : null}

      <GlassCard pal={pal}>
        <Text font={16} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1}>
          {L("菜单（点选加入 / 取消）", "菜單（點選加入 / 取消）", "Menu (tap to add / remove)")}
        </Text>
        {BREAKFAST_MENU.map((item, index) => {
          const selected = order.includes(index)
          return (
              <HStack
                key={index}
                overlay={<HitLayer radius={14} action={() => toggle(index)} />}
                alignment="center"
                spacing={10}
                padding={{ horizontal: 14, vertical: 11 }}
                frame={{ maxWidth: "infinity" }}
                background={{
                  style: selected ? "rgba(255,154,92,0.24)" : pal.chip,
                  shape: { type: "rect", cornerRadius: 14 },
                }}
              >
                <Image
                  systemName={selected ? "checkmark.circle.fill" : "plus.circle"}
                  font={18}
                  fontWeight="semibold"
                  foregroundStyle={selected ? pal.accent : pal.faint}
                />
                <Text font={16} fontWeight={selected ? "bold" : "regular"} foregroundStyle={pal.text} lineLimit={1}>
                  {item[lang]}
                </Text>
                <Spacer />
                <Text font={15} foregroundStyle={pal.sub} lineLimit={1}>
                  {`¥${item.price}`}
                </Text>
              </HStack>
          )
        })}
      </GlassCard>
    </Screen>
  )
}
