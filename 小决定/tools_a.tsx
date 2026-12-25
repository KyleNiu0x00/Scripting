/**
 * tools_a.tsx — 小决定 · 玩法组 A
 * 转盘 / 摇骰子 / 抛硬币 / 随机数 / 帮我选 / 随机分组
 * 全部原创实现；动画用 setInterval + useState 驱动 Canvas 重绘，
 * 颜色只用 pal.* 与 theme 的 TOOL_COLORS 常量色。
 */

import { Canvas, HStack, Spacer, Text, TextField, VStack, useEffect, useRef, useState } from "scripting"
import { TOOL_COLORS, ToolProps, makeL, useSavedState } from "./theme"
import { Chip, GlassCard, Hint, OptionsEditor, PrimaryButton, ResultBanner, Screen, StepperRow } from "./ui"
import { makeGroups, parseOptions, randInt, shuffle } from "./logic"

type Props = ToolProps & { onBack: () => void }

/** 转盘扇区配色：取自 TOOL_COLORS 的原创玻璃色 */
const SECTOR_COLORS = [
  TOOL_COLORS.wheel[0],
  TOOL_COLORS.dice[0],
  TOOL_COLORS.coin[0],
  TOOL_COLORS.grouping[0],
  TOOL_COLORS.drawcard[0],
  TOOL_COLORS.compare[0],
  TOOL_COLORS.collision[0],
  TOOL_COLORS.finger[0],
  TOOL_COLORS.mines[0],
  TOOL_COLORS.bottle[0],
]

function truncate(s: string, max: number): string {
  return s.length > max ? s.slice(0, max) + "…" : s
}

/** 单行文本输入（标签 + 玻璃输入框） */
function TextInputRow({
  pal,
  label,
  value,
  onChanged,
  prompt,
}: {
  pal: Props["pal"]
  label: string
  value: string
  onChanged: (v: string) => void
  prompt: string
}) {
  return (
    <VStack spacing={8} frame={{ maxWidth: "infinity" }} alignment="leading">
      <Text font={14} fontWeight="semibold" foregroundStyle={pal.sub} lineLimit={1}>
        {label}
      </Text>
      <VStack
        padding={{ horizontal: 14, vertical: 10 }}
        frame={{ maxWidth: "infinity" }}
        background={{ style: pal.inputBg, shape: { type: "rect", cornerRadius: 16 } }}
      >
        <TextField title="" value={value} onChanged={onChanged} prompt={prompt} />
      </VStack>
    </VStack>
  )
}

// ---------------------------------------------------------------- 转盘

export function WheelTool({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [text, setText] = useSavedState(
    "wheel-options",
    L("火锅\n烧烤\n面条\n寿司\n沙拉\n饺子", "火鍋\n燒烤\n麵條\n壽司\n沙拉\n餃子", "Hot pot\nBBQ\nNoodles\nSushi\nSalad\nDumplings"),
  )
  const [rotation, setRotation] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [result, setResult] = useState("")
  const timerRef = useRef<any>(null)
  const rotationRef = useRef(0)

  useEffect(() => () => {
    if (timerRef.current) clearInterval(timerRef.current)
  }, [])

  const options = parseOptions(text)
  const valid = options.length >= 2

  function spin() {
    if (spinning) return
    if (!valid) {
      feedback("error")
      return
    }
    feedback("spin")
    setResult("")
    setSpinning(true)
    const n = options.length
    const step = (Math.PI * 2) / n
    const target = randInt(0, n - 1)
    // 指针在正上方（-PI/2）；让目标扇区中心最终停在指针处
    const start = rotationRef.current
    const startNorm = ((start % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
    const targetCenter = -Math.PI / 2 - (target + 0.5) * step
    let delta = (targetCenter - startNorm) % (Math.PI * 2)
    if (delta < 0) delta += Math.PI * 2
    const total = Math.PI * 2 * randInt(5, 7) + delta
    const duration = 4200
    const t0 = Date.now()
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = setInterval(() => {
      const p = Math.min(1, (Date.now() - t0) / duration)
      const eased = 1 - Math.pow(1 - p, 4) // easeOutQuart：先快后慢
      const cur = start + total * eased
      rotationRef.current = cur
      setRotation(cur)
      if (p >= 1) {
        clearInterval(timerRef.current)
        timerRef.current = null
        setSpinning(false)
        setResult(options[target])
        feedback("win")
      }
    }, 30)
  }

  const drawWheel = (ctx: any, size: any) => {
    const cx = size.width / 2
    const cy = size.height / 2
    const r = Math.min(cx, cy) - 14
    const n = Math.max(options.length, 1)
    const step = (Math.PI * 2) / n
    // 外圈玻璃描边
    ctx.beginPath()
    ctx.arc(cx, cy, r + 6, 0, Math.PI * 2)
    ctx.fillStyle = pal.chip
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = pal.cardStroke
    ctx.stroke()
    // 扇区
    for (let i = 0; i < n; i++) {
      const a0 = rotation + i * step
      const a1 = a0 + step
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.arc(cx, cy, r, a0, a1)
      ctx.closePath()
      ctx.fillStyle = SECTOR_COLORS[i % SECTOR_COLORS.length]
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = pal.dark ? "rgba(6,6,8,0.55)" : "rgba(255,255,255,0.75)"
      ctx.stroke()
    }
    // 扇区文字（沿切线方向）
    ctx.fillStyle = "#FFFFFF"
    ctx.font = n > 8 ? 13 : 16
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    for (let i = 0; i < n; i++) {
      const mid = rotation + (i + 0.5) * step
      ctx.save()
      ctx.translate(cx + Math.cos(mid) * r * 0.64, cy + Math.sin(mid) * r * 0.64)
      ctx.rotate(mid + Math.PI / 2)
      ctx.fillText(truncate(options[i] || "", 6), 0, 0)
      ctx.restore()
    }
    // 中心毂
    ctx.beginPath()
    ctx.arc(cx, cy, 30, 0, Math.PI * 2)
    ctx.fillStyle = pal.dark ? "#1C1C22" : "#FFFFFF"
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = pal.cardStroke
    ctx.stroke()
    ctx.fillStyle = pal.accent
    ctx.font = 20
    ctx.fillText("★", cx, cy + 1)
    // 顶部指针
    ctx.beginPath()
    ctx.moveTo(cx - 13, 2)
    ctx.lineTo(cx + 13, 2)
    ctx.lineTo(cx, 30)
    ctx.closePath()
    ctx.fillStyle = pal.accent
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = pal.dark ? "rgba(6,6,8,0.6)" : "rgba(255,255,255,0.9)"
    ctx.stroke()
  }

  return (
    <Screen pal={pal} title={L("转盘", "轉盤", "Wheel")} onBack={onBack}>
      <GlassCard pal={pal}>
        <VStack frame={{ maxWidth: "infinity" }} alignment="center">
          <Canvas frame={{ width: 300, height: 300 }} opaque={false} draw={drawWheel} />
        </VStack>
        <ResultBanner
          pal={pal}
          text={result}
          sub={result ? L("就它了，不许反悔", "就它了，不許反悔", "That's the one — no take-backs") : undefined}
        />
        <PrimaryButton
          pal={pal}
          title={spinning ? L("转动中…", "轉動中…", "Spinning…") : result ? L("再转一次", "再轉一次", "Spin again") : L("开始转动", "開始轉動", "Spin")}
          action={spin}
          disabled={spinning || !valid}
        />
        {!valid ? <Hint pal={pal} text={L("至少写两个选项才能转", "至少寫兩個選項才能轉", "Add at least two options to spin")} /> : null}
      </GlassCard>
      <GlassCard pal={pal}>
        <OptionsEditor
          pal={pal}
          label={L("选项（每行一个）", "選項（每行一個）", "Options (one per line)")}
          value={text}
          onChanged={(v) => {
            setText(v)
            setResult("")
          }}
          prompt={L("火锅", "火鍋", "Hot pot")}
        />
      </GlassCard>
    </Screen>
  )
}

// ---------------------------------------------------------------- 摇骰子

const PIP_MAP: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
}

export function DiceTool({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [count, setCount] = useState(2)
  const [values, setValues] = useState<number[]>([6, 3])
  const [rolling, setRolling] = useState(false)
  const [rolled, setRolled] = useState(false)
  const timerRef = useRef<any>(null)

  useEffect(() => () => {
    if (timerRef.current) clearInterval(timerRef.current)
  }, [])

  function changeCount(n: number) {
    setCount(n)
    setRolled(false)
    setValues((prev) => {
      const next = prev.slice(0, n)
      while (next.length < n) next.push(randInt(1, 6))
      return next
    })
  }

  function roll() {
    if (rolling) return
    feedback("spin")
    setRolling(true)
    setRolled(false)
    const t0 = Date.now()
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = setInterval(() => {
      setValues(Array.from({ length: count }, () => randInt(1, 6)))
      if (Date.now() - t0 >= 800) {
        clearInterval(timerRef.current)
        timerRef.current = null
        setValues(Array.from({ length: count }, () => randInt(1, 6)))
        setRolling(false)
        setRolled(true)
        feedback("pop")
      }
    }, 70)
  }

  const rows = count <= 3 ? 1 : 2
  const canvasH = rows === 1 ? 140 : 250
  const drawDice = (ctx: any, size: any) => {
    const cols = Math.min(count, 3)
    const cellW = size.width / cols
    const cellH = size.height / rows
    const s = Math.min(cellW, cellH) - 26 // 骰子边长
    for (let i = 0; i < count; i++) {
      const col = i % 3
      const row = Math.floor(i / 3)
      const inRow = row === rows - 1 ? count - row * 3 : 3
      const rowOffsetX = (size.width - inRow * cellW) / 2
      const x = rowOffsetX + col * cellW + (cellW - s) / 2
      const y = row * cellH + (cellH - s) / 2
      const rad = s * 0.2
      // 骰面（圆角矩形）
      ctx.beginPath()
      ctx.moveTo(x + rad, y)
      ctx.lineTo(x + s - rad, y)
      ctx.arcTo(x + s, y, x + s, y + rad, rad)
      ctx.lineTo(x + s, y + s - rad)
      ctx.arcTo(x + s, y + s, x + s - rad, y + s, rad)
      ctx.lineTo(x + rad, y + s)
      ctx.arcTo(x, y + s, x, y + s - rad, rad)
      ctx.lineTo(x, y + rad)
      ctx.arcTo(x, y, x + rad, y, rad)
      ctx.closePath()
      ctx.fillStyle = pal.dark ? "#F4F2FF" : "#FFFFFF"
      ctx.fill()
      ctx.lineWidth = 1.5
      ctx.strokeStyle = pal.cardStroke
      ctx.stroke()
      // 点数
      const v = values[i] || 1
      const gap = s * 0.27
      const pipR = s * 0.085
      for (const [px, py] of PIP_MAP[v]) {
        ctx.beginPath()
        ctx.arc(x + s / 2 + px * gap, y + s / 2 + py * gap, pipR, 0, Math.PI * 2)
        ctx.fillStyle = v === 1 || v === 4 ? TOOL_COLORS.lots[0] : "#23202E"
        ctx.fill()
      }
    }
  }

  const sum = values.reduce((a, b) => a + b, 0)

  return (
    <Screen pal={pal} title={L("摇骰子", "搖骰子", "Dice")} onBack={onBack}>
      <GlassCard pal={pal}>
        <VStack frame={{ maxWidth: "infinity" }} alignment="center">
          <Canvas frame={{ width: 300, height: canvasH }} opaque={false} draw={drawDice} />
        </VStack>
        <ResultBanner
          pal={pal}
          text={rolled ? L(`总和 ${sum}`, `總和 ${sum}`, `Total ${sum}`) : ""}
          sub={rolled && count > 1 ? values.join(" + ") : undefined}
        />
        <PrimaryButton
          pal={pal}
          title={rolling ? L("摇动中…", "搖動中…", "Rolling…") : rolled ? L("再摇一次", "再搖一次", "Roll again") : L("摇骰子", "搖骰子", "Roll")}
          action={roll}
          disabled={rolling}
        />
      </GlassCard>
      <GlassCard pal={pal}>
        <StepperRow pal={pal} label={L("骰子个数", "骰子個數", "Dice")} value={count} min={1} max={6} onChange={changeCount} />
      </GlassCard>
    </Screen>
  )
}

// ---------------------------------------------------------------- 抛硬币

export function CoinTool({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [heads, setHeads] = useSavedState("coin-heads", L("正面", "正面", "Heads"))
  const [tails, setTails] = useSavedState("coin-tails", L("反面", "反面", "Tails"))
  const [face, setFace] = useState(0) // 0 正面 1 反面
  const [scaleX, setScaleX] = useState(1)
  const [flipping, setFlipping] = useState(false)
  const [done, setDone] = useState(false)
  const timerRef = useRef<any>(null)

  useEffect(() => () => {
    if (timerRef.current) clearInterval(timerRef.current)
  }, [])

  const labels = [heads.trim() || L("正面", "正面", "Heads"), tails.trim() || L("反面", "反面", "Tails")]

  function flip() {
    if (flipping) return
    feedback("flip")
    setFlipping(true)
    setDone(false)
    const finalFace = randInt(0, 1)
    const flips = 6 + (((finalFace - face) % 2) + 2) % 2 // 半圈次数奇偶与落点面一致，定格不跳面
    const duration = 1600
    const t0 = Date.now()
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = setInterval(() => {
      const p = Math.min(1, (Date.now() - t0) / duration)
      const eased = 1 - Math.pow(1 - p, 3)
      const angle = eased * flips * Math.PI
      setScaleX(Math.abs(Math.cos(angle)))
      // 每过半圈换一面；最后一刻锁定结果面
      const halfTurns = Math.floor(angle / Math.PI)
      setFace(p >= 1 ? finalFace : (face + halfTurns) % 2)
      if (p >= 1) {
        clearInterval(timerRef.current)
        timerRef.current = null
        setScaleX(1)
        setFace(finalFace)
        setFlipping(false)
        setDone(true)
        feedback("win")
      }
    }, 30)
  }

  const drawCoin = (ctx: any, size: any) => {
    const cx = size.width / 2
    const cy = size.height / 2
    const ry = Math.min(cx, cy) - 16
    const rx = Math.max(5, ry * scaleX)
    // 外圈
    ctx.beginPath()
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
    ctx.fillStyle = face === 0 ? TOOL_COLORS.coin[0] : TOOL_COLORS.coin[1]
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = pal.cardStroke
    ctx.stroke()
    // 内圈
    if (rx > 18) {
      ctx.beginPath()
      ctx.ellipse(cx, cy, rx - 12, ry - 12, 0, 0, Math.PI * 2)
      ctx.lineWidth = 2
      ctx.strokeStyle = "rgba(255,255,255,0.65)"
      ctx.stroke()
    }
    // 面文字（侧到边时隐藏）
    if (scaleX > 0.35) {
      ctx.fillStyle = "#5A3A05"
      ctx.font = 30
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"
      ctx.fillText(truncate(labels[face], 5), cx, cy - 12)
      ctx.font = 20
      ctx.fillText(face === 0 ? "★" : "☾", cx, cy + 26)
    }
  }

  return (
    <Screen pal={pal} title={L("抛硬币", "拋硬幣", "Coin flip")} onBack={onBack}>
      <GlassCard pal={pal}>
        <VStack frame={{ maxWidth: "infinity" }} alignment="center">
          <Canvas frame={{ width: 260, height: 260 }} opaque={false} draw={drawCoin} />
        </VStack>
        <ResultBanner pal={pal} text={done ? labels[face] : ""} sub={done ? L("硬币已经替你选了", "硬幣已經替你選了", "The coin has decided") : undefined} />
        <PrimaryButton
          pal={pal}
          title={flipping ? L("抛起中…", "拋起中…", "Flipping…") : done ? L("再抛一次", "再拋一次", "Flip again") : L("抛硬币", "拋硬幣", "Flip")}
          action={flip}
          disabled={flipping}
        />
      </GlassCard>
      <GlassCard pal={pal}>
        <TextInputRow pal={pal} label={L("正面写什么", "正面寫什麼", "Heads label")} value={heads} onChanged={setHeads} prompt={L("正面", "正面", "Heads")} />
        <TextInputRow pal={pal} label={L("反面写什么", "反面寫什麼", "Tails label")} value={tails} onChanged={setTails} prompt={L("反面", "反面", "Tails")} />
        <Hint pal={pal} text={L("比如正面写「去」、反面写「不去」", "比如正面寫「去」、反面寫「不去」", "Try “Go” on heads and “Stay” on tails")} />
      </GlassCard>
    </Screen>
  )
}

// ---------------------------------------------------------------- 随机数

export function RandomNumTool({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [min, setMin] = useState(1)
  const [max, setMax] = useState(100)
  const [count, setCount] = useState(1)
  const [repeat, setRepeat] = useState(true)
  const [results, setResults] = useState<number[]>([])
  const [rolling, setRolling] = useState(false)
  const timerRef = useRef<any>(null)

  useEffect(() => () => {
    if (timerRef.current) clearInterval(timerRef.current)
  }, [])

  const rangeSize = max - min + 1
  const effectiveCount = repeat ? count : Math.min(count, rangeSize)

  function setRange(lo: number, hi: number) {
    setMin(lo)
    setMax(hi)
    setResults([])
  }

  function generate() {
    if (rolling) return
    feedback("spin")
    setRolling(true)
    const lo = min
    const hi = max
    const n = effectiveCount
    const allowRepeat = repeat
    const final = (): number[] => {
      if (allowRepeat) return Array.from({ length: n }, () => randInt(lo, hi))
      return shuffle(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)).slice(0, n)
    }
    const t0 = Date.now()
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = setInterval(() => {
      setResults(Array.from({ length: n }, () => randInt(lo, hi)))
      if (Date.now() - t0 >= 600) {
        clearInterval(timerRef.current)
        timerRef.current = null
        setResults(final())
        setRolling(false)
        feedback("pop")
      }
    }, 60)
  }

  const presets: [string, number, number][] = [
    ["1–6", 1, 6],
    ["1–10", 1, 10],
    ["1–100", 1, 100],
    ["0–100", 0, 100],
  ]
  const rows: number[][] = []
  for (let i = 0; i < results.length; i += 4) rows.push(results.slice(i, i + 4))

  return (
    <Screen pal={pal} title={L("随机数", "隨機數", "Random number")} onBack={onBack}>
      <GlassCard pal={pal}>
        {results.length ? (
          <VStack spacing={10} frame={{ maxWidth: "infinity" }} alignment="center">
            {rows.map((row, ri) => (
              <HStack key={ri} spacing={10} alignment="center">
                {row.map((v, i) => (
                  <VStack
                    key={i}
                    frame={
                      results.length === 1
                        ? { width: 150, height: 104 }
                        : { width: 66, height: 58 }
                    }
                    background={{ style: pal.chip, shape: { type: "rect", cornerRadius: 18 } }}
                  >
                    <Text
                      font={results.length === 1 ? 64 : 26}
                      fontWeight="bold"
                      foregroundStyle={pal.text}
                      lineLimit={1}
                      minScaleFactor={0.6}
                    >
                      {String(v)}
                    </Text>
                  </VStack>
                ))}
              </HStack>
            ))}
          </VStack>
        ) : (
          <Hint pal={pal} text={L("设好范围，点生成", "設好範圍，點生成", "Set a range and tap generate")} />
        )}
        <PrimaryButton
          pal={pal}
          title={rolling ? L("生成中…", "生成中…", "Generating…") : results.length ? L("再来一组", "再來一組", "Generate again") : L("生成", "生成", "Generate")}
          action={generate}
          disabled={rolling}
        />
      </GlassCard>
      <GlassCard pal={pal}>
        <HStack spacing={8} frame={{ maxWidth: "infinity" }}>
          {presets.map(([label, lo, hi]) => (
            <Chip key={label} pal={pal} title={label} selected={min === lo && max === hi} action={() => setRange(lo, hi)} />
          ))}
          <Spacer />
        </HStack>
        <StepperRow
          pal={pal}
          label={L("最小值", "最小值", "Minimum")}
          value={min}
          min={-999}
          max={999}
          onChange={(v) => setRange(v, Math.max(v, max))}
        />
        <StepperRow
          pal={pal}
          label={L("最大值", "最大值", "Maximum")}
          value={max}
          min={-999}
          max={999}
          onChange={(v) => setRange(Math.min(v, min), v)}
        />
        <StepperRow pal={pal} label={L("个数", "個數", "Count")} value={count} min={1} max={10} onChange={setCount} />
        <HStack spacing={8} alignment="center" frame={{ maxWidth: "infinity" }}>
          <Text font={16} foregroundStyle={pal.text} lineLimit={1}>
            {L("重复", "重複", "Repeats")}
          </Text>
          <Spacer />
          <Chip pal={pal} title={L("可重复", "可重複", "Allow")} selected={repeat} action={() => setRepeat(true)} />
          <Chip pal={pal} title={L("不重复", "不重複", "Unique")} selected={!repeat} action={() => setRepeat(false)} />
        </HStack>
        {!repeat && count > rangeSize ? (
          <Hint
            pal={pal}
            text={L(
              `范围里只有 ${rangeSize} 个数，只能生成 ${rangeSize} 个`,
              `範圍裡只有 ${rangeSize} 個數，只能生成 ${rangeSize} 個`,
              `Only ${rangeSize} numbers in range — generating ${rangeSize}`,
            )}
          />
        ) : null}
      </GlassCard>
    </Screen>
  )
}

// ---------------------------------------------------------------- 帮我选

export function HelpChooseTool({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [question, setQuestion] = useSavedState("help-question", L("今天吃什么？", "今天吃什麼？", "What's for dinner?"))
  const [text, setText] = useSavedState(
    "help-options",
    L("自己做饭\n点外卖\n出去吃\n随便", "自己做飯\n點外賣\n出去吃\n隨便", "Cook at home\nOrder takeout\nEat out\nWhatever"),
  )
  const [highlight, setHighlight] = useState(-1)
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState("")
  const timerRef = useRef<any>(null)

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current)
  }, [])

  const options = parseOptions(text)
  const valid = options.length >= 2

  function choose() {
    if (running) return
    if (!valid) {
      feedback("error")
      return
    }
    feedback("spin")
    setResult("")
    setRunning(true)
    const n = options.length
    const target = randInt(0, n - 1)
    // 总步数：至少绕两圈，且最后一步正好落在 target
    let totalSteps = n * 2 + randInt(4, 10)
    const startIdx = highlight >= 0 ? highlight : 0
    while ((startIdx + totalSteps) % n !== target) totalSteps++
    let step = 0
    const tick = () => {
      step++
      setHighlight((startIdx + step) % n)
      if (step >= totalSteps) {
        timerRef.current = null
        setRunning(false)
        setResult(options[target])
        feedback("win")
        return
      }
      // 越接近结束跳得越慢
      const p = step / totalSteps
      const delay = 60 + Math.pow(p, 2.2) * 340
      timerRef.current = setTimeout(tick, delay)
    }
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(tick, 60)
  }

  return (
    <Screen pal={pal} title={L("帮我选", "幫我選", "Pick for me")} onBack={onBack}>
      <GlassCard pal={pal}>
        <TextInputRow
          pal={pal}
          label={L("问题", "問題", "Question")}
          value={question}
          onChanged={setQuestion}
          prompt={L("今天吃什么？", "今天吃什麼？", "What's for dinner?")}
        />
        <VStack spacing={10} frame={{ maxWidth: "infinity" }}>
          {options.map((opt, i) => {
            const active = i === highlight
            const locked = !!result && active && !running
            return (
              <HStack
                key={opt + i}
                spacing={10}
                alignment="center"
                padding={{ horizontal: 16, vertical: 13 }}
                frame={{ maxWidth: "infinity" }}
                background={{
                  style: active ? pal.accent : pal.chip,
                  shape: { type: "rect", cornerRadius: 16 },
                }}
              >
                <Text font={16} fontWeight={active ? "bold" : "medium"} foregroundStyle={active ? pal.accentText : pal.text} lineLimit={1}>
                  {opt}
                </Text>
                <Spacer />
                {locked ? (
                  <Text font={15} fontWeight="bold" foregroundStyle={pal.accentText} lineLimit={1}>
                    ★
                  </Text>
                ) : null}
              </HStack>
            )
          })}
        </VStack>
        <ResultBanner
          pal={pal}
          text={result}
          sub={result && question.trim() ? question.trim() : undefined}
        />
        <PrimaryButton
          pal={pal}
          title={running ? L("挑选中…", "挑選中…", "Picking…") : result ? L("再选一次", "再選一次", "Pick again") : L("帮我选", "幫我選", "Pick for me")}
          action={choose}
          disabled={running || !valid}
        />
        {!valid ? <Hint pal={pal} text={L("至少写两个选项", "至少寫兩個選項", "Add at least two options")} /> : null}
      </GlassCard>
      <GlassCard pal={pal}>
        <OptionsEditor
          pal={pal}
          label={L("选项（每行一个）", "選項（每行一個）", "Options (one per line)")}
          value={text}
          onChanged={(v) => {
            setText(v)
            setResult("")
            setHighlight(-1)
          }}
          prompt={L("自己做饭", "自己做飯", "Cook at home")}
        />
      </GlassCard>
    </Screen>
  )
}

// ---------------------------------------------------------------- 随机分组

export function GroupingTool({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [text, setText] = useSavedState(
    "grouping-names",
    L(
      "小明\n小红\n阿强\n小丽\n大伟\n小芳\n阿杰\n小雪",
      "小明\n小紅\n阿強\n小麗\n大偉\n小芳\n阿傑\n小雪",
      "Alex\nBella\nChris\nDana\nEthan\nFiona\nGeorge\nHana",
    ),
  )
  const [groupCount, setGroupCount] = useState(2)
  const [groups, setGroups] = useState<string[][]>([])
  const names = parseOptions(text)
  const valid = names.length >= 2
  const effectiveGroups = Math.min(groupCount, Math.max(names.length, 1))

  function group() {
    if (!valid) {
      feedback("error")
      return
    }
    feedback("spin")
    setGroups(makeGroups(names, effectiveGroups))
    feedback("win")
  }

  return (
    <Screen pal={pal} title={L("随机分组", "隨機分組", "Random groups")} onBack={onBack}>
      <GlassCard pal={pal}>
        <StepperRow pal={pal} label={L("组数", "組數", "Groups")} value={groupCount} min={2} max={6} onChange={setGroupCount} />
        <Hint
          pal={pal}
          text={L(
            `共 ${names.length} 人，分成 ${effectiveGroups} 组`,
            `共 ${names.length} 人，分成 ${effectiveGroups} 組`,
            `${names.length} people into ${effectiveGroups} groups`,
          )}
        />
        <PrimaryButton
          pal={pal}
          title={groups.length ? L("重新分组", "重新分組", "Shuffle again") : L("开始分组", "開始分組", "Make groups")}
          action={group}
          disabled={!valid}
        />
        {!valid ? <Hint pal={pal} text={L("至少写两个名字", "至少寫兩個名字", "Add at least two names")} /> : null}
      </GlassCard>

      {groups.map((members, gi) => (
        <GlassCard key={gi} pal={pal}>
          <HStack spacing={10} alignment="center" frame={{ maxWidth: "infinity" }}>
            <VStack
              frame={{ width: 34, height: 34 }}
              background={{ style: SECTOR_COLORS[gi % SECTOR_COLORS.length], shape: "circle" }}
            >
              <Text font={16} fontWeight="bold" foregroundStyle="#FFFFFF" lineLimit={1}>
                {String(gi + 1)}
              </Text>
            </VStack>
            <Text font={17} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1}>
              {L(`第 ${gi + 1} 组`, `第 ${gi + 1} 組`, `Group ${gi + 1}`)}
            </Text>
            <Spacer />
            <Text font={13} foregroundStyle={pal.sub} lineLimit={1}>
              {L(`${members.length} 人`, `${members.length} 人`, `${members.length} people`)}
            </Text>
          </HStack>
          <Text font={16} foregroundStyle={pal.text} frame={{ maxWidth: "infinity" }}>
            {members.join("  ·  ")}
          </Text>
        </GlassCard>
      ))}

      <GlassCard pal={pal}>
        <OptionsEditor
          pal={pal}
          label={L("名单（每行一个）", "名單（每行一個）", "Names (one per line)")}
          value={text}
          onChanged={(v) => {
            setText(v)
            setGroups([])
          }}
          prompt={L("小明", "小明", "Alex")}
        />
      </GlassCard>
    </Screen>
  )
}
