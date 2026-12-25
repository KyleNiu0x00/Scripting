/**
 * games_c.tsx — 小游戏组 C
 * 打地鼠 / 舒尔特方格 / 颜色记忆 / 井字棋
 * 全部文案三语（简体 / 繁體 / English），图形均为代码原创绘制，无素材、无网络。
 */

import { Canvas, HStack, Spacer, Text, VStack, ZStack, useEffect, useRef, useState } from "scripting"
import { makeL, Palette, ToolProps, useSavedState } from "./theme"
import { Chip, GlassCard, Hint, HitLayer, PrimaryButton, ResultBanner, Screen } from "./ui"

type Props = ToolProps & { onBack: () => void }

/** 定时器袋：组件卸载（返回首页）时统一清理 */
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
    []
  )
  return bag
}

/** 顶部小数据盒：标签 + 数值 */
function StatBox({ pal, label, value }: { pal: Palette; label: string; value: string }) {
  return (
    <VStack
      spacing={2}
      padding={{ vertical: 10 }}
      frame={{ width: 99 }}
      background={{ style: pal.chip, shape: { type: "rect", cornerRadius: 16 } }}
    >
      <Text font={12} foregroundStyle={pal.sub} lineLimit={1} minScaleFactor={0.8}>
        {label}
      </Text>
      <Text font={20} fontWeight="bold" foregroundStyle={pal.text} lineLimit={1} minScaleFactor={0.8}>
        {value}
      </Text>
    </VStack>
  )
}

function StatRow({ children }: { children: any }) {
  return (
    <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
      <Spacer />
      {children}
      <Spacer />
    </HStack>
  )
}

function ChipRow({ children }: { children: any }) {
  return (
    <HStack spacing={8} frame={{ maxWidth: "infinity" }}>
      <Spacer />
      {children}
      <Spacer />
    </HStack>
  )
}

// ============================================================
// 打地鼠
// ============================================================

/** 连击加成：基础 10 分，连击每多 1 次 +2，上限 +20（combo 为命中前的连击数） */
export function whackScoreGain(combo: number): number {
  return 10 + Math.min(Math.max(combo, 0), 10) * 2
}

/** 出鼠间隔（毫秒）：随已用时间加快，900ms → 380ms */
export function whackSpawnInterval(elapsedSec: number): number {
  return Math.max(380, 900 - Math.max(0, elapsedSec) * 20)
}

/** 地鼠停留时长（毫秒）：950ms → 480ms */
export function whackMoleDuration(elapsedSec: number): number {
  return Math.max(480, 950 - Math.max(0, elapsedSec) * 18)
}

type Mole = { up: boolean; until: number; hitUntil: number }

const WHACK_SECONDS = 30

export function WhackGame({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [best, setBest] = useSavedState<number>("best.whack", 0)
  const [, setTick] = useState(0)
  const bestRef = useRef(best)
  bestRef.current = best
  // interval 闭包只挂载一次，feedback 必须走 ref 取最新音效设置
  const feedbackRef = useRef(feedback)
  feedbackRef.current = feedback
  const g = useRef({
    phase: "idle" as "idle" | "playing" | "over",
    score: 0,
    combo: 0,
    maxCombo: 0,
    hits: 0,
    newRecord: false,
    endAt: 0,
    nextSpawnAt: 0,
    moles: Array.from({ length: 9 }, (_, i): Mole => ({ up: i === 4, until: 0, hitUntil: 0 })),
  })

  // 主循环：50ms 一跳，驱动出鼠/过期/倒计时；卸载清理
  useEffect(() => {
    const iv = setInterval(() => {
      const s = g.current
      if (s.phase !== "playing") return
      const now = Date.now()
      const elapsed = WHACK_SECONDS - Math.max(0, (s.endAt - now) / 1000)
      // 过期未打中：缩回并断连击
      for (const m of s.moles) {
        if (m.up && now > m.until) {
          m.up = false
          s.combo = 0
        }
      }
      // 出鼠（后半程有概率双出）
      if (now >= s.nextSpawnAt) {
        const spawnOne = () => {
          const free = s.moles.map((m, i) => (m.up || now < m.hitUntil ? -1 : i)).filter((i) => i >= 0)
          if (free.length === 0) return
          const idx = free[Math.floor(Math.random() * free.length)]
          s.moles[idx] = { up: true, until: now + whackMoleDuration(elapsed), hitUntil: 0 }
        }
        spawnOne()
        if (elapsed > 15 && Math.random() < 0.35) spawnOne()
        s.nextSpawnAt = now + whackSpawnInterval(elapsed)
      }
      if (now >= s.endAt) {
        s.phase = "over"
        s.moles = s.moles.map(() => ({ up: false, until: 0, hitUntil: 0 }))
        s.newRecord = s.score > bestRef.current && s.score > 0
        if (s.newRecord) setBest(s.score)
        feedbackRef.current("win")
      }
      setTick((t) => t + 1)
    }, 50)
    return () => clearInterval(iv)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function start() {
    const now = Date.now()
    g.current = {
      phase: "playing",
      score: 0,
      combo: 0,
      maxCombo: 0,
      hits: 0,
      newRecord: false,
      endAt: now + WHACK_SECONDS * 1000,
      nextSpawnAt: now + 250,
      moles: Array.from({ length: 9 }, (): Mole => ({ up: false, until: 0, hitUntil: 0 })),
    }
    feedback("pop")
    setTick((t) => t + 1)
  }

  function tapHole(index: number) {
    const s = g.current
    if (s.phase !== "playing") return
    const now = Date.now()
    const m = s.moles[index]
    if (now >= s.endAt) return // 时间已到（interval 还没结算）不再计分
    if (m.up && now > m.until) {
      // 已过期只是 interval 还没来得及缩回：按放跑处理，不给分
      m.up = false
      s.combo = 0
    } else if (m.up) {
      s.score += whackScoreGain(s.combo)
      s.combo += 1
      s.maxCombo = Math.max(s.maxCombo, s.combo)
      s.hits += 1
      s.moles[index] = { up: false, until: 0, hitUntil: now + 280 }
      feedback(s.combo > 0 && s.combo % 10 === 0 ? "win" : "pop")
    } else if (now >= m.hitUntil) {
      // 打空：断连击
      if (s.combo > 0) feedback("error")
      s.combo = 0
    }
    setTick((t) => t + 1)
  }

  const s = g.current
  const now = Date.now()
  const timeLeft =
    s.phase === "playing" ? Math.max(0, Math.ceil((s.endAt - now) / 1000)) : s.phase === "over" ? 0 : WHACK_SECONDS
  const progress =
    s.phase === "playing" ? Math.max(0, Math.min(1, (s.endAt - now) / (WHACK_SECONDS * 1000))) : s.phase === "over" ? 0 : 1
  const cell = 98

  const drawHole = (mole: Mole, index: number) => (ctx: any, size: any) => {
    const w = size?.width ?? cell
    const k = w / 100
    ctx.save()
    ctx.scale(k, k)
    const hit = now < mole.hitUntil
    const show = mole.up || hit || (s.phase === "idle" && index === 4)
    // 洞口
    ctx.beginPath()
    ctx.ellipse(50, 80, 38, 14, 0, 0, Math.PI * 2)
    ctx.fillStyle = pal.dark ? "#241812" : "#5C4033"
    ctx.fill()
    ctx.beginPath()
    ctx.ellipse(50, 78, 38, 14, 0, Math.PI, Math.PI * 2)
    ctx.strokeStyle = pal.dark ? "#4A3423" : "#8A6248"
    ctx.lineWidth = 4
    ctx.stroke()
    if (show) {
      // 耳朵
      for (const ex of [30, 70]) {
        ctx.beginPath()
        ctx.arc(ex, 30, 10, 0, Math.PI * 2)
        ctx.fillStyle = "#8A5A33"
        ctx.fill()
        ctx.beginPath()
        ctx.arc(ex, 30, 5, 0, Math.PI * 2)
        ctx.fillStyle = "#E8A7B8"
        ctx.fill()
      }
      // 身体
      ctx.beginPath()
      ctx.ellipse(50, 56, 28, 32, 0, 0, Math.PI * 2)
      ctx.fillStyle = "#A9744F"
      ctx.fill()
      // 肚皮
      ctx.beginPath()
      ctx.ellipse(50, 70, 17, 18, 0, 0, Math.PI * 2)
      ctx.fillStyle = "#E8CBA8"
      ctx.fill()
      // 口鼻
      ctx.beginPath()
      ctx.ellipse(50, 52, 15, 11, 0, 0, Math.PI * 2)
      ctx.fillStyle = "#F3E2C7"
      ctx.fill()
      // 鼻子
      ctx.beginPath()
      ctx.ellipse(50, 47, 6, 4.5, 0, 0, Math.PI * 2)
      ctx.fillStyle = "#E86A92"
      ctx.fill()
      // 门牙
      ctx.fillStyle = "#FFFFFF"
      ctx.fillRect(45, 56, 10, 9)
      ctx.strokeStyle = "rgba(0,0,0,0.18)"
      ctx.lineWidth = 1
      ctx.strokeRect(45, 56, 10, 9)
      ctx.beginPath()
      ctx.moveTo(50, 56)
      ctx.lineTo(50, 65)
      ctx.stroke()
      // 眼睛：打中变 X 眼
      if (hit) {
        ctx.strokeStyle = "#2B1B10"
        ctx.lineWidth = 3.5
        ctx.lineCap = "round"
        for (const ex of [38, 62]) {
          ctx.beginPath()
          ctx.moveTo(ex - 5, 33)
          ctx.lineTo(ex + 5, 43)
          ctx.moveTo(ex + 5, 33)
          ctx.lineTo(ex - 5, 43)
          ctx.stroke()
        }
        // 头顶星星
        ctx.fillStyle = "#FFD166"
        for (const [sx, sy] of [[26, 14], [50, 8], [74, 14]]) {
          ctx.beginPath()
          for (let i = 0; i < 10; i++) {
            const rad = i % 2 === 0 ? 6 : 2.6
            const a = -Math.PI / 2 + (i * Math.PI) / 5
            const x = sx + rad * Math.cos(a)
            const y = sy + rad * Math.sin(a)
            if (i === 0) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
          }
          ctx.closePath()
          ctx.fill()
        }
      } else {
        for (const ex of [38, 62]) {
          ctx.beginPath()
          ctx.arc(ex, 38, 4.5, 0, Math.PI * 2)
          ctx.fillStyle = "#2B1B10"
          ctx.fill()
          ctx.beginPath()
          ctx.arc(ex + 1.5, 36.5, 1.6, 0, Math.PI * 2)
          ctx.fillStyle = "#FFFFFF"
          ctx.fill()
        }
      }
      // 胡须
      ctx.strokeStyle = "rgba(43,27,16,0.55)"
      ctx.lineWidth = 1.6
      ctx.lineCap = "round"
      for (const dir of [-1, 1]) {
        for (const dy of [-3, 2]) {
          ctx.beginPath()
          ctx.moveTo(50 + dir * 14, 50 + dy)
          ctx.lineTo(50 + dir * 30, 48 + dy * 2)
          ctx.stroke()
        }
      }
      // 爪子
      for (const px of [28, 72]) {
        ctx.beginPath()
        ctx.ellipse(px, 76, 9, 6, 0, 0, Math.PI * 2)
        ctx.fillStyle = "#8A5A33"
        ctx.fill()
      }
    }
    // 洞口前沿土堆（盖住身体下部，营造冒出感）
    ctx.beginPath()
    ctx.ellipse(50, 86, 40, 13, 0, 0, Math.PI)
    ctx.fillStyle = pal.dark ? "#3A281A" : "#7A5238"
    ctx.fill()
    ctx.fillStyle = pal.dark ? "#54391F" : "#96684A"
    for (const [dx, dy, dr] of [[24, 88, 4], [42, 93, 3], [64, 90, 4.5], [78, 86, 3]]) {
      ctx.beginPath()
      ctx.arc(dx, dy, dr, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  return (
    <Screen pal={pal} title={L("打地鼠", "打地鼠", "Whack-a-Mole")} onBack={onBack}>
      <StatRow>
        <StatBox pal={pal} label={L("分数", "分數", "Score")} value={String(s.score)} />
        <StatBox
          pal={pal}
          label={L("连击", "連擊", "Combo")}
          value={s.combo > 1 ? `×${s.combo}` : "—"}
        />
        <StatBox pal={pal} label={L("最高分", "最高分", "Best")} value={String(Math.max(best, s.score))} />
      </StatRow>

      <GlassCard pal={pal} padding={12}>
        <VStack spacing={12} frame={{ maxWidth: "infinity" }}>
          <HStack frame={{ maxWidth: "infinity" }}>
            <Text font={15} fontWeight="semibold" foregroundStyle={pal.sub} lineLimit={1}>
              {L("剩余时间", "剩餘時間", "Time left")}
            </Text>
            <Spacer />
            <Text
              font={20}
              fontWeight="bold"
              foregroundStyle={s.phase === "playing" && timeLeft <= 5 ? "#FF5C5C" : pal.text}
              lineLimit={1}
            >
              {`${timeLeft}s`}
            </Text>
          </HStack>
          <VStack
            alignment="leading"
            frame={{ width: 310, height: 8 }}
            background={{ style: pal.chip, shape: { type: "rect", cornerRadius: 4 } }}
          >
            <VStack
              frame={{ width: Math.max(8, 310 * progress), height: 8 }}
              background={{
                style: timeLeft <= 5 && s.phase === "playing" ? "#FF5C5C" : pal.accent,
                shape: { type: "rect", cornerRadius: 4 },
              }}
            />
          </VStack>
          {[0, 1, 2].map((r) => (
            <HStack key={r} spacing={8}>
              {[0, 1, 2].map((c) => {
                const i = r * 3 + c
                return (
                  <VStack
                    key={c}
                    frame={{ width: cell, height: cell }}
                    background={{ style: pal.chip, shape: { type: "rect", cornerRadius: 22 } }}
                    overlay={<HitLayer action={() => tapHole(i)} radius={22} />}
                  >
                    <Canvas frame={{ width: cell, height: cell }} opaque={false} draw={drawHole(s.moles[i], i)} />
                  </VStack>
                )
              })}
            </HStack>
          ))}
        </VStack>
      </GlassCard>

      {s.phase === "over" ? (
        <ResultBanner
          pal={pal}
          text={L(`得分 ${s.score}`, `得分 ${s.score}`, `Score ${s.score}`)}
          sub={L(
            `打中 ${s.hits} 只 · 最高连击 ×${s.maxCombo}${s.newRecord ? " · 新纪录！" : ""}`,
            `打中 ${s.hits} 隻 · 最高連擊 ×${s.maxCombo}${s.newRecord ? " · 新紀錄！" : ""}`,
            `${s.hits} hits · max combo ×${s.maxCombo}${s.newRecord ? " · New record!" : ""}`
          )}
        />
      ) : (
        <Hint
          pal={pal}
          text={L(
            "30 秒内点中冒出的地鼠，连击越高分越多；打空或放跑都会断连击，越到后面越快。",
            "30 秒內點中冒出的地鼠，連擊越高分越多；打空或放跑都會斷連擊，越到後面越快。",
            "Tap the moles within 30 seconds. Longer combos score more; misses break the combo and it speeds up."
          )}
        />
      )}

      <PrimaryButton
        pal={pal}
        title={
          s.phase === "playing"
            ? L("重新开始", "重新開始", "Restart")
            : s.phase === "over"
              ? L("再来一局", "再來一局", "Play again")
              : L("开始游戏", "開始遊戲", "Start")
        }
        action={start}
      />
    </Screen>
  )
}

// ============================================================
// 舒尔特方格
// ============================================================

/** 生成打乱的 1..size² 数字盘（rng 可注入便于测试） */
export function makeSchulteBoard(size: number, rng: () => number = Math.random): number[] {
  const nums = Array.from({ length: size * size }, (_, i) => i + 1)
  for (let i = nums.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const t = nums[i]
    nums[i] = nums[j]
    nums[j] = t
  }
  return nums
}

/** 毫秒 → 秒（保留 0.1） */
export function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`
}

export function SchulteGame({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [size, setSize] = useState(5)
  const [board, setBoard] = useState<number[]>(() => makeSchulteBoard(5))
  const [phase, setPhase] = useState<"idle" | "playing" | "done">("idle")
  const [next, setNext] = useState(1)
  const [errors, setErrors] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [wrongIdx, setWrongIdx] = useState(-1)
  const [shakeX, setShakeX] = useState(0)
  const [bestMap, setBestMap] = useSavedState<Record<string, number>>("best.schulte", {})
  const startAtRef = useRef(0)
  const nextRef = useRef(1) // 连点时 state 闭包可能没刷新，判定走 ref 防重复触发
  const shakeTimer = useRef<any>(null)
  const wrongAtRef = useRef<{ idx: number; at: number }>({ idx: -1, at: 0 })
  const [newRecord, setNewRecord] = useState(false)
  useEffect(
    () => () => {
      if (shakeTimer.current) clearInterval(shakeTimer.current)
    },
    []
  )
  const total = size * size
  const best = bestMap[String(size)] || 0

  // 计时：100ms 刷新到 0.1 秒；卸载/结束清理
  useEffect(() => {
    if (phase !== "playing") return
    const iv = setInterval(() => setElapsed(Date.now() - startAtRef.current), 100)
    return () => clearInterval(iv)
  }, [phase])

  function clearShake() {
    if (shakeTimer.current) {
      clearInterval(shakeTimer.current)
      shakeTimer.current = null
    }
    setShakeX(0)
    setWrongIdx(-1)
  }

  function reset(nextSize: number) {
    clearShake()
    nextRef.current = 1
    setNewRecord(false)
    setSize(nextSize)
    setBoard(makeSchulteBoard(nextSize))
    setPhase("idle")
    setNext(1)
    setErrors(0)
    setElapsed(0)
    setWrongIdx(-1)
    setShakeX(0)
  }

  function start() {
    clearShake()
    nextRef.current = 1
    setNewRecord(false)
    setBoard(makeSchulteBoard(size))
    setNext(1)
    setErrors(0)
    setElapsed(0)
    setWrongIdx(-1)
    startAtRef.current = Date.now()
    setPhase("playing")
    feedback("pop")
  }

  function shake(index: number) {
    if (shakeTimer.current) clearInterval(shakeTimer.current) // 连点错格不叠加抖动定时器
    setWrongIdx(index)
    let ticks = 0
    const iv = setInterval(() => {
      ticks++
      setShakeX(ticks % 2 === 0 ? 5 : -5)
      if (ticks >= 6) {
        clearInterval(iv)
        if (shakeTimer.current === iv) shakeTimer.current = null
        setShakeX(0)
        setWrongIdx(-1)
      }
    }, 45)
    shakeTimer.current = iv
  }

  function tapCell(index: number) {
    if (phase !== "playing") return
    const value = board[index]
    const expect = nextRef.current
    if (value < expect) return // 已点过（含快速连点同一格）
    if (value !== expect) {
      const now = Date.now()
      // 同一错格抖动期间连点只算一次错误
      if (wrongAtRef.current.idx === index && now - wrongAtRef.current.at < 300) return
      wrongAtRef.current = { idx: index, at: now }
      setErrors((e) => e + 1)
      feedback("error")
      shake(index)
      return
    }
    nextRef.current = value + 1
    if (value === total) {
      const ms = Date.now() - startAtRef.current
      setElapsed(ms)
      setNext(total + 1)
      setPhase("done")
      const isRecord = !best || ms < best
      setNewRecord(isRecord)
      if (isRecord) setBestMap({ ...bestMap, [String(size)]: ms })
      feedback("win")
    } else {
      feedback("tap")
      setNext(value + 1)
    }
  }

  const cell = size === 3 ? 98 : size === 5 ? 57 : 47
  const gap = size === 3 ? 8 : size === 5 ? 6 : 5
  const font = size === 3 ? 34 : size === 5 ? 22 : 19
  const rows = Array.from({ length: size }, (_, r) => board.slice(r * size, r * size + size))

  return (
    <Screen pal={pal} title={L("舒尔特方格", "舒爾特方格", "Schulte Grid")} onBack={onBack}>
      <ChipRow>
        {[3, 5, 6].map((n) => (
          <Chip
            key={n}
            pal={pal}
            title={`${n}×${n}`}
            selected={size === n}
            action={() => {
              if (n !== size) {
                reset(n)
                feedback("tap")
              }
            }}
          />
        ))}
      </ChipRow>

      <StatRow>
        <StatBox
          pal={pal}
          label={L("下一个", "下一個", "Next")}
          value={phase === "done" ? "✓" : String(Math.min(next, total))}
        />
        <StatBox pal={pal} label={L("用时", "用時", "Time")} value={formatSeconds(elapsed)} />
        <StatBox pal={pal} label={L("最佳", "最佳", "Best")} value={best ? formatSeconds(best) : "—"} />
      </StatRow>

      <GlassCard pal={pal} padding={12}>
        <VStack spacing={gap} frame={{ maxWidth: "infinity" }}>
          {rows.map((row, r) => (
            <HStack key={r} spacing={gap}>
              {row.map((value, c) => {
                const i = r * size + c
                const doneCell = value < next
                const wrong = i === wrongIdx
                return (
                  <VStack
                    key={c}
                    frame={{ width: cell, height: cell }}
                    offset={{ x: wrong ? shakeX : 0, y: 0 }}
                    background={{
                      style: wrong
                        ? "rgba(255,92,92,0.35)"
                        : doneCell
                          ? pal.dark
                            ? "rgba(47,191,155,0.20)"
                            : "rgba(47,191,155,0.25)"
                          : pal.chip,
                      shape: { type: "rect", cornerRadius: size === 3 ? 22 : 14 },
                    }}
                    overlay={<HitLayer action={() => tapCell(i)} radius={14} />}
                  >
                    {/* 子内容必须铺满格：overlay 点击层只撑到子内容大小，只有数字时整格点不动（真机实测） */}
                    <VStack frame={{ width: cell, height: cell }}>
                      <Text
                        font={font}
                        fontWeight="bold"
                        foregroundStyle={doneCell ? pal.faint : pal.text}
                        lineLimit={1}
                      >
                        {String(value)}
                      </Text>
                    </VStack>
                  </VStack>
                )
              })}
            </HStack>
          ))}
        </VStack>
      </GlassCard>

      {phase === "done" ? (
        <ResultBanner
          pal={pal}
          text={L(
            `完成！${formatSeconds(elapsed)}`,
            `完成！${formatSeconds(elapsed)}`,
            `Done in ${formatSeconds(elapsed)}`
          )}
          sub={L(
            `点错 ${errors} 次${newRecord ? " · 新纪录！" : ""}`,
            `點錯 ${errors} 次${newRecord ? " · 新紀錄！" : ""}`,
            `${errors} mistakes${newRecord ? " · New record!" : ""}`
          )}
        />
      ) : (
        <Hint
          pal={pal}
          text={L(
            `按 1 到 ${total} 的顺序依次点击，越快越好，点错会抖动提醒。`,
            `按 1 到 ${total} 的順序依次點擊，越快越好，點錯會抖動提醒。`,
            `Tap the numbers from 1 to ${total} in order, as fast as you can. Wrong taps shake.`
          )}
        />
      )}

      <PrimaryButton
        pal={pal}
        title={
          phase === "playing"
            ? L("重新开始", "重新開始", "Restart")
            : phase === "done"
              ? L("再来一局", "再來一局", "Play again")
              : L("开始计时", "開始計時", "Start")
        }
        action={start}
      />
    </Screen>
  )
}

// ============================================================
// 颜色记忆（Simon）
// ============================================================

/** 序列追加一个随机色（0-3，rng 可注入便于测试） */
export function colorMemNext(seq: number[], rng: () => number = Math.random): number[] {
  return [...seq, Math.floor(rng() * 4)]
}

/** 播放步进间隔（毫秒）：关卡越高越快，700 → 420 */
export function colorMemStepMs(level: number): number {
  return Math.max(420, 700 - Math.max(0, level - 1) * 22)
}

const COLOR_PADS = [
  { dim: "#1E7A4C", lit: "#3DDC84", glyph: "●" },
  { dim: "#A8323E", lit: "#FF5C6E", glyph: "▲" },
  { dim: "#B8860B", lit: "#FFD166", glyph: "■" },
  { dim: "#2456A6", lit: "#4DA3FF", glyph: "◆" },
]

export function ColorMemGame({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const timers = useTimerBag()
  const [phase, setPhase] = useState<"idle" | "showing" | "input" | "pause" | "over">("idle")
  const [seq, setSeq] = useState<number[]>([])
  const [inputIdx, setInputIdx] = useState(0)
  const [lit, setLit] = useState(-1)
  const [best, setBest] = useSavedState<number>("best.colormem", 0)
  const flashToken = useRef(0)
  const roundToken = useRef(0)
  const [newRecord, setNewRecord] = useState(false)
  // 快速连点时 state 闭包可能没刷新，判定走 ref 防重复推进/重复追加序列
  const phaseRef = useRef(phase)
  const inputIdxRef = useRef(0)
  const seqRef = useRef<number[]>([])
  seqRef.current = seq
  const feedbackRef = useRef(feedback)
  feedbackRef.current = feedback
  function changePhase(next: typeof phase) {
    phaseRef.current = next
    setPhase(next)
  }
  function changeInputIdx(next: number) {
    inputIdxRef.current = next
    setInputIdx(next)
  }
  const level = seq.length
  const completed = phase === "over" ? Math.max(0, level - 1) : level

  // 播放序列：逐个亮起，播完解锁输入；卸载/阶段变化清理全部定时器
  useEffect(() => {
    if (phase !== "showing" || seq.length === 0) return
    const step = colorMemStepMs(seq.length)
    const onMs = Math.floor(step * 0.62)
    const local: any[] = []
    seq.forEach((pad, i) => {
      local.push(
        setTimeout(() => {
          setLit(pad)
          feedbackRef.current("tap")
        }, 450 + i * step)
      )
      local.push(setTimeout(() => setLit(-1), 450 + i * step + onMs))
    })
    local.push(
      setTimeout(() => {
        setLit(-1)
        changeInputIdx(0)
        changePhase("input")
      }, 450 + seq.length * step + 120)
    )
    return () => local.forEach((t) => clearTimeout(t))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, seq])

  function start() {
    flashToken.current++
    roundToken.current++
    setNewRecord(false)
    const first = colorMemNext([])
    seqRef.current = first
    setSeq(first)
    changeInputIdx(0)
    setLit(-1)
    changePhase("showing")
    feedback("pop")
  }

  function flash(pad: number) {
    const token = ++flashToken.current
    setLit(pad)
    const t = setTimeout(() => {
      if (flashToken.current === token) setLit(-1)
    }, 260)
    timers.current.push(t)
  }

  function tapPad(pad: number) {
    if (phaseRef.current !== "input") return // 播放/暂停期间锁定（ref 防连点穿透）
    flash(pad)
    const curSeq = seqRef.current
    const idx = inputIdxRef.current
    if (pad !== curSeq[idx]) {
      changePhase("over")
      // 失败时真正完成的是上一关：seq 长 - 1（旧代码用 completed 在 input 阶段多记一关）
      const doneLevels = Math.max(0, curSeq.length - 1)
      const isRecord = doneLevels > best && doneLevels > 0
      setNewRecord(isRecord)
      if (doneLevels > best) setBest(doneLevels)
      feedback("boom")
      return
    }
    if (idx + 1 >= curSeq.length) {
      // 本关完成：短暂停顿后追加一色并播放
      feedback("win")
      changePhase("pause")
      const round = roundToken.current
      const t = setTimeout(() => {
        if (roundToken.current !== round) return // 已重开，作废
        setSeq((prev) => {
          const nextSeq = colorMemNext(prev)
          seqRef.current = nextSeq
          return nextSeq
        })
        changePhase("showing")
      }, 750)
      timers.current.push(t)
    } else {
      feedback("pop")
      changeInputIdx(idx + 1)
    }
  }

  const statusText =
    phase === "idle"
      ? L("记住亮起的顺序，再照着点回来", "記住亮起的順序，再照著點回來", "Watch the sequence, then tap it back")
      : phase === "showing"
        ? L("仔细看…", "仔細看…", "Watch closely…")
        : phase === "pause"
          ? L("过关！下一关…", "過關！下一關…", "Cleared! Next level…")
        : phase === "input"
          ? L(
              `轮到你了（${inputIdx}/${level}）`,
              `輪到你了（${inputIdx}/${level}）`,
              `Your turn (${inputIdx}/${level})`
            )
          : L("记错了，游戏结束", "記錯了，遊戲結束", "Wrong pad — game over")

  return (
    <Screen pal={pal} title={L("颜色记忆", "顏色記憶", "Color Memory")} onBack={onBack}>
      <StatRow>
        <StatBox pal={pal} label={L("关卡", "關卡", "Level")} value={level ? String(level) : "—"} />
        <StatBox
          pal={pal}
          label={L("进度", "進度", "Progress")}
          value={phase === "input" ? `${inputIdx}/${level}` : "—"}
        />
        <StatBox pal={pal} label={L("最高关卡", "最高關卡", "Best level")} value={best ? String(best) : "—"} />
      </StatRow>

      <GlassCard pal={pal} padding={12}>
        <VStack spacing={12} frame={{ maxWidth: "infinity" }}>
          {[0, 1].map((r) => (
            <HStack key={r} spacing={12}>
              {[0, 1].map((c) => {
                const i = r * 2 + c
                const pad = COLOR_PADS[i]
                const isLit = lit === i
                return (
                  <VStack
                    key={c}
                    spacing={0}
                    frame={{ width: 146, height: 146 }}
                    background={{
                      style: isLit ? pad.lit : pad.dim,
                      shape: { type: "rect", cornerRadius: 30 },
                    }}
                    overlay={<HitLayer action={() => tapPad(i)} radius={30} />}
                  >
                    <ZStack frame={{ width: 146, height: 146 }}>
                      {isLit ? (
                        <VStack
                          frame={{ width: 146, height: 146 }}
                          background={{
                            style: "rgba(255,255,255,0.28)",
                            shape: { type: "rect", cornerRadius: 30 },
                          }}
                        />
                      ) : null}
                      <Text
                        font={40}
                        fontWeight="bold"
                        foregroundStyle={isLit ? "#FFFFFF" : "rgba(255,255,255,0.55)"}
                        lineLimit={1}
                      >
                        {pad.glyph}
                      </Text>
                    </ZStack>
                  </VStack>
                )
              })}
            </HStack>
          ))}
          <Text
            font={16}
            fontWeight="semibold"
            foregroundStyle={phase === "over" ? "#FF5C5C" : pal.text}
            lineLimit={1}
            minScaleFactor={0.75}
            multilineTextAlignment="center"
            frame={{ maxWidth: "infinity" }}
          >
            {statusText}
          </Text>
        </VStack>
      </GlassCard>

      {phase === "over" ? (
        <ResultBanner
          pal={pal}
          text={L(`完成 ${completed} 关`, `完成 ${completed} 關`, `${completed} levels cleared`)}
          sub={
            newRecord
              ? L("新纪录！", "新紀錄！", "New record!")
              : L(`最高纪录 ${best} 关`, `最高紀錄 ${best} 關`, `Best: ${best} levels`)
          }
        />
      ) : (
        <Hint
          pal={pal}
          text={L(
            "每过一关序列多一个颜色，播放也会越来越快。播放时不能点击。",
            "每過一關序列多一個顏色，播放也會越來越快。播放時不能點擊。",
            "Each level adds one color and playback speeds up. Pads are locked while playing."
          )}
        />
      )}

      <PrimaryButton
        pal={pal}
        title={
          phase === "idle"
            ? L("开始游戏", "開始遊戲", "Start")
            : phase === "over"
              ? L("再来一局", "再來一局", "Play again")
              : L("重新开始", "重新開始", "Restart")
        }
        action={start}
      />
    </Screen>
  )
}

// ============================================================
// 井字棋
// ============================================================

export type TttMark = "X" | "O" | ""

export const TTT_LINES: number[][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
]

/** 胜负判定：返回获胜方与连线下标，无胜者返回 null */
export function tttWinner(board: TttMark[]): { mark: "X" | "O"; line: number[] } | null {
  for (const line of TTT_LINES) {
    const [a, b, c] = line
    if (board[a] !== "" && board[a] === board[b] && board[a] === board[c]) {
      return { mark: board[a] as "X" | "O", line }
    }
  }
  return null
}

export function tttIsFull(board: TttMark[]): boolean {
  return board.every((c) => c !== "")
}

export function tttEmptyCells(board: TttMark[]): number[] {
  return board.map((c, i) => (c === "" ? i : -1)).filter((i) => i >= 0)
}

/** minimax 评分（ai 视角）：赢得越快分越高，输得越慢分越高 */
export function tttMinimaxScore(board: TttMark[], ai: "X" | "O", turn: "X" | "O", depth: number): number {
  const win = tttWinner(board)
  if (win) return win.mark === ai ? 10 - depth : depth - 10
  if (tttIsFull(board)) return 0
  const next: "X" | "O" = turn === "X" ? "O" : "X"
  let bestScore = turn === ai ? -Infinity : Infinity
  for (const i of tttEmptyCells(board)) {
    const nextBoard = board.map((c, j) => (j === i ? turn : c))
    const score = tttMinimaxScore(nextBoard, ai, next, depth + 1)
    bestScore = turn === ai ? Math.max(bestScore, score) : Math.min(bestScore, score)
  }
  return bestScore
}

/** AI 最佳落子（minimax 不败）；无空位返回 -1 */
export function tttBestMove(board: TttMark[], ai: "X" | "O"): number {
  const human: "X" | "O" = ai === "X" ? "O" : "X"
  let bestScore = -Infinity
  let bestIndex = -1
  for (const i of tttEmptyCells(board)) {
    const nextBoard = board.map((c, j) => (j === i ? ai : c))
    const score = tttMinimaxScore(nextBoard, ai, human, 0)
    if (score > bestScore) {
      bestScore = score
      bestIndex = i
    }
  }
  return bestIndex
}

type TttScore = { win: number; draw: number; lose: number }

export function TicTacToeGame({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [mode, setMode] = useState<"ai" | "duo">("ai")
  const [humanMark, setHumanMark] = useState<"X" | "O">("X")
  const [board, setBoard] = useState<TttMark[]>(() => Array(9).fill(""))
  const [turn, setTurn] = useState<"X" | "O">("X")
  const [score, setScore] = useSavedState<TttScore>("score.tictactoe", { win: 0, draw: 0, lose: 0 })
  const aiMark: "X" | "O" = humanMark === "X" ? "O" : "X"
  // 快速连点时 state 闭包可能没刷新，落子判定与战绩走 ref，防重复落子/重复计数
  const boardRef = useRef(board)
  const turnRef = useRef(turn)
  const scoreRef = useRef(score)
  scoreRef.current = score
  const modeRef = useRef(mode)
  const humanRef = useRef(humanMark)
  const win = tttWinner(board)
  const full = tttIsFull(board)
  const over = !!win || full
  const aiTurn = mode === "ai" && !over && turn === aiMark

  function reset(nextMode: "ai" | "duo", nextHuman: "X" | "O") {
    modeRef.current = nextMode
    humanRef.current = nextHuman
    boardRef.current = Array(9).fill("")
    turnRef.current = "X"
    setMode(nextMode)
    setHumanMark(nextHuman)
    setBoard(Array(9).fill(""))
    setTurn("X")
  }

  function place(index: number, mark: "X" | "O", base: TttMark[]) {
    if (base[index] !== "" || tttWinner(base)) return
    const nextBoard = base.map((c, i) => (i === index ? mark : c))
    boardRef.current = nextBoard
    turnRef.current = mark === "X" ? "O" : "X"
    setBoard(nextBoard)
    setTurn(turnRef.current)
    const w = tttWinner(nextBoard)
    if (w) {
      feedback(modeRef.current === "duo" || w.mark === humanRef.current ? "win" : "boom")
      if (modeRef.current === "ai") {
        const cur = scoreRef.current
        const nextScore =
          w.mark === humanRef.current ? { ...cur, win: cur.win + 1 } : { ...cur, lose: cur.lose + 1 }
        scoreRef.current = nextScore
        setScore(nextScore)
      }
    } else if (tttIsFull(nextBoard)) {
      feedback("flip")
      if (modeRef.current === "ai") {
        const nextScore = { ...scoreRef.current, draw: scoreRef.current.draw + 1 }
        scoreRef.current = nextScore
        setScore(nextScore)
      }
    } else {
      feedback("pop")
    }
  }

  function tapCell(index: number) {
    const curBoard = boardRef.current
    if (tttWinner(curBoard) || tttIsFull(curBoard) || curBoard[index] !== "") return
    const curTurn = turnRef.current
    const curAiMark: "X" | "O" = humanRef.current === "X" ? "O" : "X"
    if (modeRef.current === "ai" && curTurn === curAiMark) return
    place(index, curTurn, curBoard)
  }

  // AI 落子：稍等 450ms 像真人思考；卸载/局势变化清理
  useEffect(() => {
    if (!aiTurn) return
    const t = setTimeout(() => {
      const curBoard = boardRef.current
      if (tttWinner(curBoard) || tttIsFull(curBoard)) return
      const move = tttBestMove(curBoard, aiMark)
      if (move >= 0) place(move, aiMark, curBoard)
    }, 450)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiTurn, board])

  const statusText = win
    ? mode === "duo"
      ? L(`${win.mark} 获胜！`, `${win.mark} 獲勝！`, `${win.mark} wins!`)
      : win.mark === humanMark
        ? L("你赢了！", "你贏了！", "You win!")
        : L("AI 获胜", "AI 獲勝", "AI wins")
    : full
      ? L("平局", "平局", "Draw")
      : aiTurn
        ? L("AI 思考中…", "AI 思考中…", "AI is thinking…")
        : mode === "duo"
          ? L(`轮到 ${turn} 落子`, `輪到 ${turn} 落子`, `${turn} to move`)
          : L("轮到你了", "輪到你了", "Your turn")

  const cell = 98

  return (
    <Screen pal={pal} title={L("井字棋", "井字棋", "Tic-Tac-Toe")} onBack={onBack}>
      <ChipRow>
        <Chip
          pal={pal}
          title={L("人机对战", "人機對戰", "Vs AI")}
          selected={mode === "ai"}
          action={() => {
            if (mode !== "ai") {
              reset("ai", humanMark)
              feedback("tap")
            }
          }}
        />
        <Chip
          pal={pal}
          title={L("双人对战", "雙人對戰", "2 Players")}
          selected={mode === "duo"}
          action={() => {
            if (mode !== "duo") {
              reset("duo", humanMark)
              feedback("tap")
            }
          }}
        />
      </ChipRow>

      {mode === "ai" ? (
        <ChipRow>
          <Chip
            pal={pal}
            title={L("我先手（X）", "我先手（X）", "I start (X)")}
            selected={humanMark === "X"}
            action={() => {
              if (humanMark !== "X") {
                reset("ai", "X")
                feedback("tap")
              }
            }}
          />
          <Chip
            pal={pal}
            title={L("AI 先手（我 O）", "AI 先手（我 O）", "AI starts (I'm O)")}
            selected={humanMark === "O"}
            action={() => {
              if (humanMark !== "O") {
                reset("ai", "O")
                feedback("tap")
              }
            }}
          />
        </ChipRow>
      ) : null}

      {mode === "ai" ? (
        <StatRow>
          <StatBox pal={pal} label={L("胜", "勝", "Wins")} value={String(score.win)} />
          <StatBox pal={pal} label={L("平", "平", "Draws")} value={String(score.draw)} />
          <StatBox pal={pal} label={L("负", "負", "Losses")} value={String(score.lose)} />
        </StatRow>
      ) : null}

      <GlassCard pal={pal} padding={12}>
        <VStack spacing={12} frame={{ maxWidth: "infinity" }}>
          {[0, 1, 2].map((r) => (
            <HStack key={r} spacing={8}>
              {[0, 1, 2].map((c) => {
                const i = r * 3 + c
                const mark = board[i]
                const inLine = !!win && win.line.includes(i)
                return (
                  <VStack
                    key={c}
                    frame={{ width: cell, height: cell }}
                    background={{
                      style: inLine ? pal.accent : pal.chip,
                      shape: { type: "rect", cornerRadius: 22 },
                    }}
                    overlay={<HitLayer action={() => tapCell(i)} radius={22} />}
                  >
                    {/* 子内容铺满格撑住点击层（同舒尔特真机教训） */}
                    <VStack frame={{ width: cell, height: cell }}>
                    <Text
                      font={46}
                      fontWeight="bold"
                      foregroundStyle={
                        inLine
                          ? pal.accentText
                          : mark === "X"
                            ? "#FF5C7A"
                            : mark === "O"
                              ? "#2E9BFF"
                              : "rgba(0,0,0,0)"
                      }
                      lineLimit={1}
                    >
                      {mark === "X" ? "✕" : mark === "O" ? "○" : "·"}
                    </Text>
                    </VStack>
                  </VStack>
                )
              })}
            </HStack>
          ))}
          <Text
            font={17}
            fontWeight="semibold"
            foregroundStyle={win ? pal.accent : pal.text}
            lineLimit={1}
            minScaleFactor={0.75}
            multilineTextAlignment="center"
            frame={{ maxWidth: "infinity" }}
          >
            {statusText}
          </Text>
        </VStack>
      </GlassCard>

      <Hint
        pal={pal}
        text={
          mode === "ai"
            ? L(
                "AI 用 minimax 全盘推演，理论上不败——能逼平它就是胜利。比分会自动保存。",
                "AI 用 minimax 全盤推演，理論上不敗——能逼平它就是勝利。比分會自動保存。",
                "The AI searches every move with minimax and cannot lose — a draw is a win. Scores are saved."
              )
            : L(
                "两个人轮流在同一台手机上落子，先连成三子的一方获胜。",
                "兩個人輪流在同一台手機上落子，先連成三子的一方獲勝。",
                "Take turns on the same phone. First to connect three wins."
              )
        }
      />

      <PrimaryButton
        pal={pal}
        title={over ? L("再来一局", "再來一局", "Play again") : L("重新开始", "重新開始", "Restart")}
        action={() => {
          reset(mode, humanMark)
          feedback("tap")
        }}
      />
    </Screen>
  )
}
