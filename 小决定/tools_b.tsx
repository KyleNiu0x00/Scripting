/**
 * tools_b.tsx — 小决定玩法组 B：抽签 / 转瓶 / 扫雷 / 指尖互动 / 空枪 / 海盗刺桶
 * 全部文案三语（makeL），颜色走 pal，主按钮 PrimaryButton，每页 Screen 外壳。
 * 动画用 setInterval / setTimeout + useState，卸载时清理 timer。
 */

import { Button, Canvas, HStack, Image, Spacer, Text, VStack, ZStack, useEffect, useRef, useState } from "scripting"
import { makeL, ToolProps, useSavedState } from "./theme"
import { Chip, GlassCard, Hint, HitLayer, OptionsEditor, PrimaryButton, ResultBanner, Screen, StepperRow } from "./ui"
import { parseOptions, pickOne, randInt } from "./logic"

type Props = ToolProps & { onBack: () => void }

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

// ---------------------------------------------------------------- 抽签
export function LotsTool({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [text, setText] = useSavedState(
    "lots-fortunes",
    L(
      "上上签\n上签\n中签\n下签\n再来一次",
      "上上籤\n上籤\n中籤\n下籤\n再來一次",
      "Best luck\nGood luck\nFair luck\nPoor luck\nDraw again",
    ),
  )
  const [shaking, setShaking] = useState(false)
  const [shake, setShake] = useState({ x: 0, y: 0 })
  const [result, setResult] = useState("")
  const timers = useTimerBag()

  function draw() {
    if (shaking) return
    const options = parseOptions(text)
    if (options.length === 0) {
      feedback("error")
      setResult(L("先写几支签文吧", "先寫幾支籤文吧", "Add some fortunes first"))
      return
    }
    setResult("")
    setShaking(true)
    feedback("spin")
    let ticks = 0
    const iv = setInterval(() => {
      ticks++
      // 签筒左右抖动，幅度随时间收小
      const amp = Math.max(2, 10 - ticks * 0.6)
      setShake({ x: (ticks % 2 === 0 ? 1 : -1) * amp, y: ticks % 3 === 0 ? -3 : 0 })
      if (ticks >= 14) {
        clearInterval(iv)
        setShake({ x: 0, y: 0 })
        setShaking(false)
        setResult(pickOne(options) || "")
        feedback("win")
      }
    }, 65)
    timers.current.push(iv)
  }

  // 签筒视觉：一排签条 + 筒身，抽中后中间一支升高
  const stickHeights = [64, 78, 70, 84, 72, 80, 66]
  return (
    <Screen pal={pal} title={L("抽签", "抽籤", "Draw Lots")} onBack={onBack}>
      <GlassCard pal={pal}>
        <ZStack frame={{ maxWidth: "infinity", height: 190 }} offset={shake}>
          <VStack spacing={0} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
            <Spacer />
            <HStack spacing={7} alignment="bottom">
              {stickHeights.map((h, i) => {
                const lifted = !!result && i === 3
                return (
                  <VStack
                    key={i}
                    frame={{ width: 16, height: lifted ? h + 34 : h }}
                    background={{
                      style: lifted ? pal.accent : i % 2 === 0 ? "#E8C98A" : "#D9B36C",
                      shape: { type: "rect", cornerRadius: 5 },
                    }}
                  >
                    <VStack frame={{ width: 16, height: 12 }} background={{ style: "#C0392B", shape: { type: "rect", cornerRadius: 5 } }} />
                    <Spacer />
                  </VStack>
                )
              })}
            </HStack>
            <VStack
              spacing={6}
              padding={{ vertical: 12 }}
              frame={{ width: 190 }}
              background={{ style: "#8A5A33", shape: { type: "rect", cornerRadius: 14 } }}
            >
              <VStack frame={{ width: 190, height: 3 }} background={{ style: "rgba(255,255,255,0.35)", shape: { type: "rect", cornerRadius: 2 } }} />
              <Text font={15} fontWeight="bold" foregroundStyle="#FFF3E0" lineLimit={1}>
                {L("小 决 定", "小 決 定", "DECIDE")}
              </Text>
              <VStack frame={{ width: 190, height: 3 }} background={{ style: "rgba(255,255,255,0.35)", shape: { type: "rect", cornerRadius: 2 } }} />
            </VStack>
          </VStack>
        </ZStack>
        <ResultBanner
          pal={pal}
          text={result}
          sub={result ? L("签文已出，听它的吧", "籤文已出，聽它的吧", "The lot has spoken") : undefined}
        />
        <PrimaryButton
          pal={pal}
          title={shaking ? L("摇签中…", "搖籤中…", "Shaking…") : result ? L("再抽一支", "再抽一支", "Draw again") : L("抽签", "抽籤", "Draw a lot")}
          action={draw}
          disabled={shaking}
        />
      </GlassCard>
      <GlassCard pal={pal}>
        <OptionsEditor
          pal={pal}
          label={L("签文（每行一支）", "籤文（每行一支）", "Fortunes (one per line)")}
          value={text}
          onChanged={setText}
          prompt={L("一行一支签", "一行一支籤", "One fortune per line")}
        />
        <Hint pal={pal} text={L("心里默念问题，摇一摇签筒，抽到的就是答案。", "心裡默念問題，搖一搖籤筒，抽到的就是答案。", "Think of your question, shake the tube, and take the answer.")} />
      </GlassCard>
    </Screen>
  )
}

// ---------------------------------------------------------------- 转瓶
const PLAYER_COLORS = ["#FF7A59", "#5B8CFF", "#2FBF9B", "#FFB03A", "#FF7AC3", "#9B5CFF", "#00B8A9", "#E84C6F"]

export function BottleTool({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [players, setPlayers] = useState(4)
  const [angle, setAngle] = useState(0) // 0 = 指向正上方（1 号位）
  const [spinning, setSpinning] = useState(false)
  const [winner, setWinner] = useState(-1)
  const timers = useTimerBag()
  const angleRef = useRef(0)

  function changePlayers(v: number) {
    if (spinning) return
    setPlayers(v)
    setWinner(-1)
  }

  function spin() {
    if (spinning) return
    const target = randInt(0, players - 1)
    const sector = 360 / players
    const jitter = (Math.random() - 0.5) * sector * 0.5
    const start = angleRef.current
    const startNorm = ((start % 360) + 360) % 360
    let delta = target * sector + jitter - startNorm
    delta = ((delta % 360) + 360) % 360
    const end = start + 360 * 5 + delta
    setWinner(-1)
    setSpinning(true)
    feedback("spin")
    const t0 = Date.now()
    const duration = 3400
    const iv = setInterval(() => {
      const p = Math.min(1, (Date.now() - t0) / duration)
      const ease = 1 - Math.pow(1 - p, 3) // ease-out cubic，越转越慢
      const a = start + (end - start) * ease
      angleRef.current = a
      setAngle(a)
      if (p >= 1) {
        clearInterval(iv)
        setSpinning(false)
        setWinner(target)
        feedback("win")
      }
    }, 30)
    timers.current.push(iv)
  }

  return (
    <Screen pal={pal} title={L("转瓶", "轉瓶", "Spin the Bottle")} onBack={onBack}>
      <GlassCard pal={pal}>
        <Canvas
          frame={{ width: 320, height: 320 }}
          opaque={false}
          draw={(ctx: any, sz: any) => {
            const cx = sz.width / 2
            const cy = sz.height / 2
            const tableR = 102
            // 圆桌
            ctx.beginPath()
            ctx.arc(cx, cy, tableR, 0, Math.PI * 2)
            ctx.fillStyle = pal.dark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.55)"
            ctx.fill()
            ctx.strokeStyle = pal.cardStroke
            ctx.lineWidth = 1.5
            ctx.stroke()
            ctx.beginPath()
            ctx.arc(cx, cy, tableR - 16, 0, Math.PI * 2)
            ctx.strokeStyle = pal.dark ? "rgba(255,255,255,0.10)" : "rgba(23,20,31,0.08)"
            ctx.stroke()
            // 座位标号
            for (let i = 0; i < players; i++) {
              const a = ((i * 360) / players - 90) * (Math.PI / 180)
              const x = cx + (tableR + 25) * Math.cos(a)
              const y = cy + (tableR + 25) * Math.sin(a)
              const isWinner = winner === i
              ctx.beginPath()
              ctx.arc(x, y, isWinner ? 21 : 17, 0, Math.PI * 2)
              ctx.fillStyle = PLAYER_COLORS[i % PLAYER_COLORS.length]
              ctx.globalAlpha = winner >= 0 && !isWinner ? 0.35 : 1
              ctx.fill()
              ctx.globalAlpha = 1
              if (isWinner) {
                ctx.strokeStyle = "#FFFFFF"
                ctx.lineWidth = 3
                ctx.stroke()
              }
              ctx.font = 15
              ctx.textAlign = "center"
              ctx.textBaseline = "middle"
              ctx.fillStyle = "#FFFFFF"
              ctx.fillText(String(i + 1), x, y + 1)
            }
            // 瓶子（瓶口指向 angle 方向）
            ctx.save()
            ctx.translate(cx, cy)
            ctx.rotate((angle * Math.PI) / 180)
            // 瓶身
            ctx.beginPath()
            ctx.ellipse(0, 34, 27, 46, 0, 0, Math.PI * 2)
            const g = ctx.createLinearGradient(-27, 0, 27, 0)
            g.addColorStop(0, "#5E35B1")
            g.addColorStop(0.5, "#B388FF")
            g.addColorStop(1, "#4527A0")
            ctx.fillStyle = g
            ctx.fill()
            // 瓶颈 + 瓶口
            ctx.beginPath()
            ctx.moveTo(-13, 6)
            ctx.lineTo(-7, -62)
            ctx.lineTo(7, -62)
            ctx.lineTo(13, 6)
            ctx.closePath()
            ctx.fillStyle = "#7C4DFF"
            ctx.fill()
            ctx.beginPath()
            ctx.ellipse(0, -64, 10, 6, 0, 0, Math.PI * 2)
            ctx.fillStyle = "#311B92"
            ctx.fill()
            ctx.beginPath()
            ctx.ellipse(0, -64, 5, 3, 0, 0, Math.PI * 2)
            ctx.fillStyle = "#D1C4E9"
            ctx.fill()
            // 高光
            ctx.beginPath()
            ctx.ellipse(-11, 22, 6, 30, 0.15, 0, Math.PI * 2)
            ctx.fillStyle = "rgba(255,255,255,0.45)"
            ctx.fill()
            // 瓶底
            ctx.beginPath()
            ctx.ellipse(0, 74, 18, 8, 0, 0, Math.PI * 2)
            ctx.fillStyle = "rgba(49,27,146,0.85)"
            ctx.fill()
            ctx.restore()
          }}
        />
        <ResultBanner
          pal={pal}
          text={winner >= 0 ? L(`瓶口指向 ${winner + 1} 号`, `瓶口指向 ${winner + 1} 號`, `Bottle points to #${winner + 1}`) : ""}
          sub={winner >= 0 ? L("就是你了，别躲", "就是你了，別躲", "That's you — no hiding") : undefined}
        />
        <PrimaryButton
          pal={pal}
          title={spinning ? L("转动中…", "轉動中…", "Spinning…") : L("转瓶子", "轉瓶子", "Spin the bottle")}
          action={spin}
          disabled={spinning}
        />
      </GlassCard>
      <GlassCard pal={pal}>
        <StepperRow
          pal={pal}
          label={L("参与人数", "參與人數", "Players")}
          value={players}
          min={2}
          max={8}
          onChange={changePlayers}
        />
        <Hint pal={pal} text={L("围成一圈按号就座，瓶口停下指向谁，谁就来。", "圍成一圈按號就座，瓶口停下指向誰，誰就來。", "Sit in a circle by number. Whoever the bottle points to is it.")} />
      </GlassCard>
    </Screen>
  )
}

// ---------------------------------------------------------------- 指尖互动
const FINGER_COLORS = ["#FF5C7A", "#5B8CFF", "#2FBF9B", "#FFB03A", "#9B5CFF", "#00B8A9"]

export function FingerTool({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [count, setCount] = useState(4)
  const [joined, setJoined] = useState<boolean[]>(() => [false, false, false, false, false, false])
  const [highlight, setHighlight] = useState(-1)
  const [winner, setWinner] = useState(-1)
  const [running, setRunning] = useState(false)
  const timers = useTimerBag()

  const joinedIdx = joined.slice(0, count).map((j, i) => (j ? i : -1)).filter((i) => i >= 0)

  function changeCount(v: number) {
    if (running) return
    setCount(v)
    setWinner(-1)
    setHighlight(-1)
  }

  function toggleJoin(i: number) {
    if (running) return
    setWinner(-1)
    setHighlight(-1)
    setJoined((prev) => prev.map((j, k) => (k === i ? !j : j)))
    feedback("tap")
  }

  function start() {
    if (running) return
    if (joinedIdx.length < 2) {
      feedback("error")
      return
    }
    const win = pickOne(joinedIdx) as number
    setWinner(-1)
    setRunning(true)
    feedback("spin")
    // 跑马灯序列：绕圈减速，最后一步正好落在赢家
    const order = joinedIdx
    const winPos = order.indexOf(win)
    const totalSteps = order.length * 3 + winPos + 1
    let step = 0
    const tick = () => {
      setHighlight(order[step % order.length])
      step++
      if (step >= totalSteps) {
        setWinner(win)
        setRunning(false)
        feedback("win")
        return
      }
      const p = step / totalSteps
      const delay = 80 + Math.pow(p, 2.2) * 420 // 越来越慢
      const t = setTimeout(tick, delay)
      timers.current.push(t)
    }
    tick()
  }

  function reset() {
    if (running) return
    setJoined([false, false, false, false, false, false])
    setHighlight(-1)
    setWinner(-1)
    feedback("tap")
  }

  const indices = Array.from({ length: count }, (_, i) => i)
  const rowA = indices.slice(0, 3)
  const rowB = indices.slice(3)

  const circle = (i: number) => {
    const isJoined = joined[i]
    const isHi = highlight === i
    const isWin = winner === i
    const size = isWin ? 96 : isHi ? 88 : 80
    return (
        <VStack
          key={i}
          spacing={4}
          frame={{ width: 104 }}
          overlay={<HitLayer radius={20} action={() => toggleJoin(i)} />}
        >
          <ZStack frame={{ width: 100, height: 100 }}>
            <VStack
              frame={{ width: size, height: size }}
              background={{
                style: isJoined ? FINGER_COLORS[i % FINGER_COLORS.length] : pal.chip,
                shape: "circle",
              }}
              opacity={isJoined ? (winner >= 0 && !isWin ? 0.35 : 1) : 0.55}
              shadow={isHi || isWin ? { color: FINGER_COLORS[i % FINGER_COLORS.length], radius: 18, x: 0, y: 0 } : undefined}
            >
              <Image
                systemName={isWin ? "crown.fill" : "hand.point.up.left.fill"}
                font={isWin ? 34 : 28}
                foregroundStyle={isJoined ? "#FFFFFF" : pal.faint}
              />
            </VStack>
          </ZStack>
          <Text font={14} fontWeight="semibold" foregroundStyle={isJoined ? pal.text : pal.faint} lineLimit={1}>
            {L(`${i + 1} 号`, `${i + 1} 號`, `Player ${i + 1}`)}
          </Text>
        </VStack>
    )
  }

  return (
    <Screen pal={pal} title={L("指尖互动", "指尖互動", "Finger Pick")} onBack={onBack}>
      <GlassCard pal={pal}>
        <VStack spacing={10} frame={{ maxWidth: "infinity" }}>
          <HStack spacing={6}>{rowA.map(circle)}</HStack>
          {rowB.length > 0 ? <HStack spacing={6}>{rowB.map(circle)}</HStack> : null}
        </VStack>
        <ResultBanner
          pal={pal}
          text={winner >= 0 ? L(`选中 ${winner + 1} 号！`, `選中 ${winner + 1} 號！`, `Player ${winner + 1} is picked!`) : ""}
          sub={
            winner >= 0
              ? L("光圈停在谁那儿，谁就来", "光圈停在誰那兒，誰就來", "The light stopped on you")
              : joinedIdx.length < 2
                ? L("至少点亮 2 个圆圈再开始", "至少點亮 2 個圓圈再開始", "Light up at least 2 circles to start")
                : L(`已加入 ${joinedIdx.length} 人`, `已加入 ${joinedIdx.length} 人`, `${joinedIdx.length} players in`)
          }
        />
        <PrimaryButton
          pal={pal}
          title={running ? L("挑选中…", "挑選中…", "Picking…") : L("开始挑选", "開始挑選", "Start picking")}
          action={start}
          disabled={running || joinedIdx.length < 2}
        />
        <HStack frame={{ maxWidth: "infinity" }}>
          <Spacer />
          <Chip pal={pal} title={L("清空重选", "清空重選", "Clear all")} action={reset} />
          <Spacer />
        </HStack>
      </GlassCard>
      <GlassCard pal={pal}>
        <StepperRow pal={pal} label={L("圆圈数量", "圓圈數量", "Circles")} value={count} min={2} max={6} onChange={changeCount} />
        <Hint
          pal={pal}
          text={L(
            "玩法：每人选一个圆圈点一下点亮（就像把手指按上去），都就位后点「开始挑选」，光圈跑动减速停下，停在谁那儿就选谁。",
            "玩法：每人選一個圓圈點一下點亮（就像把手指按上去），都就位後點「開始挑選」，光圈跑動減速停下，停在誰那兒就選誰。",
            "How to play: each player taps a circle to light it up, as if pressing a finger on it. Then start — the light races around, slows down, and picks whoever it lands on.",
          )}
        />
      </GlassCard>
    </Screen>
  )
}

// ---------------------------------------------------------------- 空枪（玩具左轮）
export function GunTool({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [bullet, setBullet] = useState(() => randInt(0, 5))
  const [current, setCurrent] = useState(0) // 当前弹巢 0-5
  const [over, setOver] = useState(false)
  const [lastSafe, setLastSafe] = useState(false)

  function restart() {
    setBullet(randInt(0, 5))
    setCurrent(0)
    setOver(false)
    setLastSafe(false)
    feedback("spin")
  }

  function pull() {
    if (over) return
    if (current === bullet) {
      setOver(true)
      setLastSafe(false)
      feedback("boom")
    } else {
      setLastSafe(true)
      setCurrent((c) => c + 1)
      feedback("pop")
    }
  }

  // 弹轮视觉：6 个巢位围一圈
  const chamber = (i: number) => {
    const a = ((i * 60 - 90) * Math.PI) / 180
    const x = 62 * Math.cos(a)
    const y = 62 * Math.sin(a)
    const fired = i < current || (over && i === bullet)
    const isBulletHit = over && i === bullet
    const isCurrent = !over && i === current
    return (
      <VStack
        key={i}
        frame={{ width: 44, height: 44 }}
        offset={{ x, y }}
        background={{
          style: isBulletHit ? "#FF3B30" : fired ? "#2FBF9B" : isCurrent ? pal.accent : pal.chip,
          shape: "circle",
        }}
        shadow={isCurrent ? { color: "rgba(240,123,63,0.55)", radius: 12, x: 0, y: 0 } : undefined}
      >
        <Text font={17} fontWeight="bold" foregroundStyle={fired || isCurrent ? "#FFFFFF" : pal.faint} lineLimit={1}>
          {isBulletHit ? "✹" : fired ? "✓" : String(i + 1)}
        </Text>
      </VStack>
    )
  }

  return (
    <Screen pal={pal} title={L("空枪", "空槍", "Toy Revolver")} onBack={onBack}>
      <GlassCard pal={pal}>
        <ZStack frame={{ width: 200, height: 200 }}>
          <VStack
            frame={{ width: 190, height: 190 }}
            background={{ style: pal.chip, shape: "circle" }}
          />
          {[0, 1, 2, 3, 4, 5].map(chamber)}
          <VStack frame={{ width: 52, height: 52 }} background={{ style: pal.card, shape: "circle" }}>
            <Image systemName="scope" font={24} foregroundStyle={pal.accent} />
          </VStack>
        </ZStack>
        {/* 剩余巢位圆点 */}
        <HStack spacing={8}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <VStack
              key={i}
              frame={{ width: 12, height: 12 }}
              background={{
                style: over && i === bullet ? "#FF3B30" : i < current ? "#2FBF9B" : pal.faint,
                shape: "circle",
              }}
            />
          ))}
        </HStack>
        <ResultBanner
          pal={pal}
          text={
            over
              ? L("砰！彩带喷出来啦", "砰！彩帶噴出來啦", "Bang! Out come the streamers")
              : lastSafe
                ? L("咔哒，空枪，安全过关", "喀噠，空槍，安全過關", "Click — empty. You're safe")
                : ""
          }
          sub={
            over
              ? L(`实弹在第 ${bullet + 1} 号巢，本局结束`, `實彈在第 ${bullet + 1} 號巢，本局結束`, `The live round was chamber ${bullet + 1}. Game over.`)
              : L(
                  `还剩 ${6 - current} 个巢位，轮到下一位`,
                  `還剩 ${6 - current} 個巢位，輪到下一位`,
                  `${6 - current} chambers left — next player`,
                )
          }
        />
        {over ? (
          <PrimaryButton pal={pal} title={L("再来一局", "再來一局", "Play again")} action={restart} />
        ) : (
          <PrimaryButton
            pal={pal}
            title={L(`第 ${current + 1} 位，扣扳机`, `第 ${current + 1} 位，扣扳機`, `Player ${current + 1}, pull the trigger`)}
            action={pull}
          />
        )}
        {!over && current > 0 ? (
          <HStack frame={{ maxWidth: "infinity" }}>
            <Spacer />
            <Chip pal={pal} title={L("重新装弹", "重新裝彈", "Reload & reshuffle")} action={restart} />
            <Spacer />
          </HStack>
        ) : null}
      </GlassCard>
      <Hint
        pal={pal}
        text={L(
          "玩具左轮游戏：6 个弹巢里藏 1 发「彩带弹」，大家轮流扣扳机，空枪就安全过关，喷出彩带的那位请客。",
          "玩具左輪遊戲：6 個彈巢裡藏 1 發「彩帶彈」，大家輪流扣扳機，空槍就安全過關，噴出彩帶的那位請客。",
          "A toy revolver game: one streamer round hides in 6 chambers. Take turns pulling the trigger — empty means safe, streamers mean you treat everyone.",
        )}
      />
    </Screen>
  )
}

// ---------------------------------------------------------------- 海盗刺桶
const PIRATE_HOLES = 12

export function PirateTool({ lang, pal, feedback, onBack }: Props) {
  const L = makeL(lang)
  const [trigger, setTrigger] = useState(() => randInt(0, PIRATE_HOLES - 1))
  const [inserted, setInserted] = useState<boolean[]>(() => Array.from({ length: PIRATE_HOLES }, () => false))
  const [popped, setPopped] = useState(false)
  const [popProgress, setPopProgress] = useState(0) // 0 藏在桶里，1 完全弹出
  const timers = useTimerBag()

  const usedCount = inserted.filter(Boolean).length
  const remaining = PIRATE_HOLES - usedCount

  function restart() {
    setTrigger(randInt(0, PIRATE_HOLES - 1))
    setInserted(Array.from({ length: PIRATE_HOLES }, () => false))
    setPopped(false)
    setPopProgress(0)
    feedback("tap")
  }

  function poke(index: number) {
    if (popped || inserted[index]) return
    setInserted((prev) => prev.map((v, i) => (i === index ? true : v)))
    if (index === trigger) {
      setPopped(true)
      feedback("boom")
      // 海盗跳出动画：快速上冲 + 回弹
      let t = 0
      const iv = setInterval(() => {
        t += 1
        const p = Math.min(1, t / 12)
        // easeOutBack
        const c = 1.70158
        const eased = 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2)
        setPopProgress(eased)
        if (p >= 1) clearInterval(iv)
      }, 30)
      timers.current.push(iv)
    } else {
      feedback("pop")
    }
  }

  const holeRows: number[][] = []
  for (let r = 0; r < 3; r++) holeRows.push(Array.from({ length: 4 }, (_, c) => r * 4 + c))

  return (
    <Screen pal={pal} title={L("海盗刺桶", "海盜刺桶", "Pirate Barrel")} onBack={onBack}>
      <GlassCard pal={pal}>
        <ZStack frame={{ maxWidth: "infinity", height: 230 }}>
          {/* 海盗（弹出时升起放大） */}
          <VStack
            frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
            offset={{ x: 0, y: 46 - popProgress * 78 }}
            scaleEffect={0.55 + popProgress * 0.55}
            opacity={popProgress > 0.02 ? 1 : 0}
          >
            <Canvas
              frame={{ width: 150, height: 150 }}
              opaque={false}
              draw={(ctx: any) => {
                // 脸
                ctx.beginPath()
                ctx.arc(75, 86, 42, 0, Math.PI * 2)
                ctx.fillStyle = "#FFCF9E"
                ctx.fill()
                // 胡子
                ctx.beginPath()
                ctx.ellipse(75, 116, 34, 20, 0, 0, Math.PI)
                ctx.fillStyle = "#3A2A20"
                ctx.fill()
                // 眼罩
                ctx.beginPath()
                ctx.arc(58, 80, 13, 0, Math.PI * 2)
                ctx.fillStyle = "#1C1C22"
                ctx.fill()
                ctx.beginPath()
                ctx.moveTo(38, 62)
                ctx.lineTo(112, 92)
                ctx.strokeStyle = "#1C1C22"
                ctx.lineWidth = 5
                ctx.stroke()
                // 另一只眼
                ctx.beginPath()
                ctx.arc(94, 80, 5, 0, Math.PI * 2)
                ctx.fillStyle = "#1C1C22"
                ctx.fill()
                // 嘴（惊讶 O 型）
                ctx.beginPath()
                ctx.ellipse(75, 108, 8, 11, 0, 0, Math.PI * 2)
                ctx.fillStyle = "#7A3B2E"
                ctx.fill()
                // 海盗帽
                ctx.beginPath()
                ctx.ellipse(75, 52, 52, 20, 0, Math.PI, Math.PI * 2)
                ctx.fillStyle = "#23232B"
                ctx.fill()
                ctx.beginPath()
                ctx.ellipse(75, 54, 58, 12, 0, 0, Math.PI * 2)
                ctx.fillStyle = "#2E2E38"
                ctx.fill()
                // 帽徽骷髅
                ctx.beginPath()
                ctx.arc(75, 40, 11, 0, Math.PI * 2)
                ctx.fillStyle = "#FFFFFF"
                ctx.fill()
                ctx.beginPath()
                ctx.arc(71, 39, 3, 0, Math.PI * 2)
                ctx.arc(79, 39, 3, 0, Math.PI * 2)
                ctx.fillStyle = "#23232B"
                ctx.fill()
              }}
            />
            <Spacer />
          </VStack>
          {/* 木桶 */}
          <VStack spacing={0} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
            <Spacer />
            <VStack
              spacing={7}
              padding={{ vertical: 14 }}
              frame={{ width: 210 }}
              background={{ style: "#9C6633", shape: { type: "rect", cornerRadius: 22 } }}
            >
              <VStack frame={{ width: 210, height: 8 }} background={{ style: "#6E4520", shape: { type: "rect", cornerRadius: 4 } }} />
              <Text font={16} fontWeight="bold" foregroundStyle="#FFE9CF" lineLimit={1}>
                {popped ? L("海盗跳出来啦！", "海盜跳出來啦！", "The pirate pops out!") : L("小心，里面有海盗", "小心，裡面有海盜", "Careful — pirate inside")}
              </Text>
              <VStack frame={{ width: 210, height: 8 }} background={{ style: "#6E4520", shape: { type: "rect", cornerRadius: 4 } }} />
            </VStack>
          </VStack>
        </ZStack>
        <ResultBanner
          pal={pal}
          text={popped ? L("就是这一剑！", "就是這一劍！", "That was the sword!") : ""}
          sub={
            popped
              ? L(`共插了 ${usedCount} 把剑，海盗被你惊醒了`, `共插了 ${usedCount} 把劍，海盜被你驚醒了`, `${usedCount} swords in — you woke the pirate`)
              : L(`还剩 ${remaining} 个孔，轮流插剑`, `還剩 ${remaining} 個孔，輪流插劍`, `${remaining} holes left — take turns`)
          }
        />
        {/* 12 个插孔 */}
        <VStack spacing={10} frame={{ maxWidth: "infinity" }}>
          {holeRows.map((row, r) => (
            <HStack key={r} spacing={12}>
              {row.map((index) => {
                const used = inserted[index]
                const isTriggerHit = popped && index === trigger
                return (
                    <VStack
                      key={index}
                      overlay={<HitLayer radius={999} action={() => poke(index)} />}
                      frame={{ width: 62, height: 62 }}
                      background={{
                        style: isTriggerHit ? "#FF3B30" : used ? pal.chip : "#B57E46",
                        shape: "circle",
                      }}
                      shadow={used ? undefined : { color: "rgba(0,0,0,0.25)", radius: 6, x: 0, y: 3 }}
                    >
                      <Text
                        font={used ? 26 : 15}
                        fontWeight="bold"
                        foregroundStyle={used ? (isTriggerHit ? "#FFFFFF" : pal.accent) : "rgba(255,255,255,0.85)"}
                        lineLimit={1}
                      >
                        {used ? "†" : String(index + 1)}
                      </Text>
                    </VStack>
                )
              })}
            </HStack>
          ))}
        </VStack>
        <PrimaryButton pal={pal} title={L("重新开始", "重新開始", "Restart")} action={restart} />
      </GlassCard>
      <Hint
        pal={pal}
        text={L(
          "12 个孔里只有 1 个会惊醒海盗。轮流点一个孔插进小剑，安全就标记 †，插中触发点的那位，海盗当场跳出来。",
          "12 個孔裡只有 1 個會驚醒海盜。輪流點一個孔插進小劍，安全就標記 †，插中觸發點的那位，海盜當場跳出來。",
          "Only 1 of the 12 holes wakes the pirate. Take turns poking a sword in — safe holes get a †, and whoever hits the trigger gets the pirate.",
        )}
      />
    </Screen>
  )
}
