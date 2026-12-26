/**
 * app.tsx — 小决定首页（选一下）+ 设置页 + 玩法路由
 * 首页第一行固定：转盘 / 摇骰子 / 抛硬币；其余 16 个玩法顺序打乱（Kyle 指定）。
 * 卡片与顶栏用 Liquid Glass 玻璃效果，图标为 icons.tsx 原创重绘。
 */

import { GeometryReader, HStack, Image, Navigation, ScrollView, Spacer, Text, VStack, ZStack, useColorScheme, useMemo, useRef, useState } from "scripting"
import { Appearance, Lang, Prefs, SOUND_PACKS, SoundPack, loadPrefs, makeFeedback, makeL, palette, savePrefs, useSavedState } from "./theme"
import { Backdrop, Chip, GlassCard, HitLayer, TopBar } from "./ui"
import { moveStep, moveTo, normalizeOrder, normalizePinned, togglePin } from "./order"
import { BrandMark } from "./brand"
import { ToolIcon } from "./icons"
import { CoinTool, DiceTool, GroupingTool, HelpChooseTool, RandomNumTool, WheelTool } from "./tools_a"
import { BottleTool, FingerTool, GunTool, LotsTool, PirateTool } from "./tools_b"
import { BreakfastTool, CollisionTool, CompareTool, DrawCardTool, FlipCardTool, ScoreTool, UndercoverTool } from "./tools_c"

type ToolDef = { id: string; zh: string; tw: string; en: string }

/** 第一行固定，其余打乱后的顺序 */
const TOOLS: ToolDef[] = [
  { id: "wheel", zh: "转盘", tw: "轉盤", en: "Wheel" },
  { id: "dice", zh: "摇骰子", tw: "搖骰子", en: "Dice" },
  { id: "coin", zh: "抛硬币", tw: "拋硬幣", en: "Coin Flip" },
  { id: "drawcard", zh: "抽牌", tw: "抽牌", en: "Draw a Card" },
  { id: "grouping", zh: "随机分组", tw: "隨機分組", en: "Random Groups" },
  { id: "breakfast", zh: "早餐铺", tw: "早餐舖", en: "Breakfast" },
  { id: "compare", zh: "比大小", tw: "比大小", en: "High Card" },
  { id: "finger", zh: "指尖互动", tw: "指尖互動", en: "Finger Pick" },
  { id: "lots", zh: "抽签", tw: "抽籤", en: "Draw Lots" },
  { id: "undercover", zh: "谁是卧底", tw: "誰是臥底", en: "Undercover" },
  { id: "randomnum", zh: "随机数", tw: "隨機數", en: "Random Number" },
  { id: "pirate", zh: "海盗刺桶", tw: "海盜刺桶", en: "Pirate Barrel" },
  { id: "flipcard", zh: "翻牌", tw: "翻牌", en: "Memory Cards" },
  { id: "bottle", zh: "转瓶", tw: "轉瓶", en: "Spin the Bottle" },
  { id: "score", zh: "计分板", tw: "計分板", en: "Scoreboard" },
  { id: "gun", zh: "空枪", tw: "空槍", en: "Blank Shot" },
  { id: "collision", zh: "碰撞球", tw: "碰撞球", en: "Bouncing Balls" },
  { id: "helpchoose", zh: "帮我选", tw: "幫我選", en: "Pick for Me" },
]

export default function App() {
  const dismiss = Navigation.useDismiss()
  const systemScheme = useColorScheme()
  const [prefs, setPrefs] = useState<Prefs>(() => loadPrefs())
  const [route, setRoute] = useState<string>("home")

  // 首页长按排序/置顶（Kyle 2026-12-26）：长按任意卡片进排序模式，
  // 点另一张卡片把选中的移到那里，操作条可置顶/左右移/恢复默认，顺序自动保存
  const [savedOrder, setSavedOrder] = useSavedState<string[]>("home.order", TOOLS.map((t) => t.id))
  const [savedPinned, setSavedPinned] = useSavedState<string[]>("home.pinned", [])
  const order = normalizeOrder(savedOrder, TOOLS.map((t) => t.id))
  const pinned = normalizePinned(savedPinned, order)
  const [editMode, setEditMode] = useState(false)
  const [selectedId, setSelectedId] = useState<string>("")
  const suppressTapRef = useRef(0)
  const orderedTools = order
    .map((id) => TOOLS.find((t) => t.id === id))
    .filter((t): t is ToolDef => !!t)
  const selectedTool = TOOLS.find((t) => t.id === selectedId)

  function cardTap(id: string) {
    if (Date.now() - suppressTapRef.current < 700) return
    if (!editMode) {
      feedback("tap")
      setRoute(id)
      return
    }
    feedback("tap")
    if (selectedId && selectedId !== id) {
      setSavedOrder(moveTo(order, pinned, selectedId, id))
    } else {
      setSelectedId(id)
    }
  }
  function cardLongPress(id: string) {
    suppressTapRef.current = Date.now()
    setSelectedId(id)
    if (!editMode) {
      setEditMode(true)
      feedback("pop")
    }
  }

  const dark = prefs.appearance === "system" ? systemScheme === "dark" : prefs.appearance === "dark"
  const pal = useMemo(() => palette(dark), [dark])
  const L = makeL(prefs.lang)
  const feedback = useMemo(() => makeFeedback(prefs), [prefs.sound, prefs.soundPack])

  function update(next: Prefs) {
    setPrefs(next)
    savePrefs(next)
  }

  const toolProps = { lang: prefs.lang, pal, feedback, onBack: () => setRoute("home") }

  let body: any
  switch (route) {
    case "wheel": body = <WheelTool {...toolProps} />; break
    case "dice": body = <DiceTool {...toolProps} />; break
    case "coin": body = <CoinTool {...toolProps} />; break
    case "randomnum": body = <RandomNumTool {...toolProps} />; break
    case "helpchoose": body = <HelpChooseTool {...toolProps} />; break
    case "grouping": body = <GroupingTool {...toolProps} />; break
    case "lots": body = <LotsTool {...toolProps} />; break
    case "bottle": body = <BottleTool {...toolProps} />; break
    case "finger": body = <FingerTool {...toolProps} />; break
    case "gun": body = <GunTool {...toolProps} />; break
    case "pirate": body = <PirateTool {...toolProps} />; break
    case "score": body = <ScoreTool {...toolProps} />; break
    case "compare": body = <CompareTool {...toolProps} />; break
    case "flipcard": body = <FlipCardTool {...toolProps} />; break
    case "drawcard": body = <DrawCardTool {...toolProps} />; break
    case "undercover": body = <UndercoverTool {...toolProps} />; break
    case "collision": body = <CollisionTool {...toolProps} />; break
    case "breakfast": body = <BreakfastTool {...toolProps} />; break
    case "settings":
      body = (
        <Settings
          prefs={prefs}
          pal={pal}
          onChange={update}
          onBack={() => setRoute("home")}
          feedback={feedback}
        />
      )
      break
    default:
      body = (
        <ZStack frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
          <Backdrop pal={pal} />
          <VStack spacing={0} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
            <TopBar pal={pal} title={L("选一下", "選一下", "Pick One")} leftIcon="gearshape.fill" onLeft={() => { feedback("tap"); setRoute("settings") }} rightIcon="xmark" onRight={() => dismiss()} />
            {editMode ? (
              <VStack spacing={8} padding={{ horizontal: 16, bottom: 12 }} frame={{ maxWidth: "infinity" }}>
                <Text font={13} foregroundStyle={pal.sub} lineLimit={2} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
                  {L(
                    `排序中：已选「${selectedTool ? selectedTool.zh : ""}」，点另一张卡片移到那里`,
                    `排序中：已選「${selectedTool ? selectedTool.tw : ""}」，點另一張卡片移到那裡`,
                    `Sorting: "${selectedTool ? selectedTool.en : ""}" selected — tap another card to move it there`,
                  )}
                </Text>
                <HStack spacing={8} frame={{ maxWidth: "infinity" }}>
                  <Spacer />
                  <Chip
                    pal={pal}
                    title={pinned.includes(selectedId) ? L("取消置顶", "取消置頂", "Unpin") : L("📌 置顶", "📌 置頂", "📌 Pin")}
                    selected={pinned.includes(selectedId)}
                    action={() => {
                      const next = togglePin(order, pinned, selectedId)
                      setSavedOrder(next.order)
                      setSavedPinned(next.pinned)
                      feedback("pop")
                    }}
                  />
                  <Chip pal={pal} title="◀" action={() => { setSavedOrder(moveStep(order, pinned, selectedId, -1)); feedback("tap") }} />
                  <Chip pal={pal} title="▶" action={() => { setSavedOrder(moveStep(order, pinned, selectedId, 1)); feedback("tap") }} />
                  <Chip
                    pal={pal}
                    title={L("恢复默认", "恢復預設", "Reset")}
                    action={() => {
                      setSavedOrder(TOOLS.map((t) => t.id))
                      setSavedPinned([])
                      feedback("tap")
                    }}
                  />
                  <Chip
                    pal={pal}
                    title={L("完成", "完成", "Done")}
                    selected={true}
                    action={() => {
                      setEditMode(false)
                      feedback("pop")
                    }}
                  />
                  <Spacer />
                </HStack>
              </VStack>
            ) : null}
            <GeometryReader>
              {(proxy) => {
                // 卡片尺寸按屏宽算死：Button 会把 maxWidth 收缩到内容宽（1.1.0 真机实测成窄胶囊），
                // 所以不用 Button、不用 maxWidth，直接给死宽高 + onTapGesture
                const cardW = Math.floor((proxy.size.width - 32 - 28) / 3)
                const cardH = Math.round(cardW * 1.12)
                return (
                  <ScrollView scrollIndicator="never">
                    <VStack spacing={14} padding={{ horizontal: 16, top: 2, bottom: 30 }} frame={{ maxWidth: "infinity" }}>
                      {chunk(orderedTools, 3).map((row, ri) => (
                        <HStack key={ri} spacing={14} alignment="top" frame={{ maxWidth: "infinity" }}>
                          {row.map((tool) => (
                            <VStack
                              key={tool.id}
                              spacing={9}
                              frame={{ width: cardW, height: cardH }}
                              background={{ style: editMode && selectedId === tool.id ? "rgba(240,123,63,0.30)" : pal.card, shape: { type: "rect", cornerRadius: 26 } }}
                              scaleEffect={editMode && selectedId === tool.id ? 1.05 : 1}
                              glassEffect={{ glass: UIGlass.regular().interactive(), shape: { type: "rect", cornerRadius: 26 } } as any}
                              overlay={
                                <VStack
                                  frame={{ width: cardW, height: cardH }}
                                  background={{ style: "rgba(0,0,0,0.001)", shape: { type: "rect", cornerRadius: 26 } }}
                                  onTapGesture={() => cardTap(tool.id)}
                                  onLongPressGesture={{ minDuration: 450, perform: () => cardLongPress(tool.id) }}
                                >
                                  <Text font={1} foregroundStyle="rgba(0,0,0,0)" lineLimit={1} frame={{ width: cardW, height: cardH }}>
                                    ·
                                  </Text>
                                </VStack>
                              }
                            >
                              <ToolIcon id={tool.id} size={58} />
                              <Text font={15} fontWeight="medium" foregroundStyle={pal.text} lineLimit={1} minScaleFactor={0.75}>
                                {(pinned.includes(tool.id) ? "📌 " : "") + L(tool.zh, tool.tw, tool.en)}
                              </Text>
                            </VStack>
                          ))}
                          {row.length < 3
                            ? Array.from({ length: 3 - row.length }).map((_, i) => (
                                <VStack key={"sp" + i} frame={{ width: cardW, height: cardH }} />
                              ))
                            : null}
                        </HStack>
                      ))}
                      {!editMode ? (
                        <Text font={12} foregroundStyle={pal.faint} lineLimit={1} frame={{ maxWidth: "infinity" }} multilineTextAlignment="center">
                          {L("长按卡片可排序 / 置顶", "長按卡片可排序 / 置頂", "Long-press a card to sort / pin")}
                        </Text>
                      ) : null}
                    </VStack>
                  </ScrollView>
                )
              }}
            </GeometryReader>
          </VStack>
        </ZStack>
      )
  }

  return (
    <VStack
      frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
      preferredColorScheme={prefs.appearance === "system" ? undefined : prefs.appearance}
    >
      {body}
    </VStack>
  )
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
  return out
}

// ---------------- 设置页 ----------------

function Settings({
  prefs,
  pal,
  onChange,
  onBack,
  feedback,
}: {
  prefs: Prefs
  pal: ReturnType<typeof palette>
  onChange: (p: Prefs) => void
  onBack: () => void
  feedback: ReturnType<typeof makeFeedback>
}) {
  const L = makeL(prefs.lang)
  const [open, setOpen] = useState<"lang" | "appearance" | "sound" | null>(null)

  const langLabel = prefs.lang === "zh" ? "简体中文" : prefs.lang === "tw" ? "繁體中文" : "English"
  const appearanceLabel =
    prefs.appearance === "system"
      ? L("跟随系统", "跟隨系統", "System")
      : prefs.appearance === "light"
        ? L("浅色", "淺色", "Light")
        : L("深色", "深色", "Dark")

  const row = (icon: string, title: string, value: string, key: "lang" | "appearance" | "sound") => (
      <HStack
        alignment="center"
        spacing={14}
        frame={{ maxWidth: "infinity" }}
        padding={{ vertical: 6 }}
        overlay={
          <HitLayer
            radius={12}
            action={() => {
              feedback("tap")
              setOpen(open === key ? null : key)
            }}
          />
        }
      >
        <Image systemName={icon} font={24} foregroundStyle={pal.accent} frame={{ width: 32 }} />
        <Text font={18} foregroundStyle={pal.text} lineLimit={1}>
          {title}
        </Text>
        <Spacer />
        <Text font={16} foregroundStyle={pal.sub} lineLimit={1}>
          {value}
        </Text>
        <Image systemName={open === key ? "chevron.down" : "chevron.right"} font={14} fontWeight="semibold" foregroundStyle={pal.faint} />
      </HStack>
  )

  const option = (title: string, selected: boolean, action: () => void) => (
      <HStack
        alignment="center"
        frame={{ maxWidth: "infinity" }}
        padding={{ leading: 46, vertical: 8 }}
        overlay={
          <HitLayer
            radius={12}
            action={() => {
              feedback("tap")
              action()
              setOpen(null)
            }}
          />
        }
      >
        <Text font={16} foregroundStyle={selected ? pal.accent : pal.text} fontWeight={selected ? "bold" : "regular"} lineLimit={1}>
          {title}
        </Text>
        <Spacer />
        {selected ? <Image systemName="checkmark" font={15} fontWeight="bold" foregroundStyle={pal.accent} /> : null}
      </HStack>
  )

  const divider = (
    <VStack frame={{ maxWidth: "infinity", height: 1 }} padding={{ leading: 46 }}>
      <VStack frame={{ maxWidth: "infinity", height: 1 }} background={{ style: pal.cardStroke, shape: { type: "rect", cornerRadius: 1 } }} />
    </VStack>
  )

  const toggleRow = (icon: string, title: string, value: boolean, set: (v: boolean) => void) => (
    <HStack alignment="center" spacing={14} frame={{ maxWidth: "infinity" }} padding={{ vertical: 6 }}>
      <Image systemName={icon} font={24} foregroundStyle={pal.accent} frame={{ width: 32 }} />
      <Text font={18} foregroundStyle={pal.text} lineLimit={1}>
        {title}
      </Text>
      <Spacer />
      {/* 自绘开关：系统 Toggle 不带标题在真机不渲染（1.1.0 实测），改自绘橙色胶囊 */}
      <HStack
        frame={{ width: 56, height: 32 }}
        padding={{ horizontal: 3 }}
        background={{
          style: value ? pal.accent : pal.chip,
          shape: { type: "rect", cornerRadius: 999 },
        }}
        overlay={
          <HitLayer
            radius={999}
            action={() => {
              const v = !value
              set(v)
              if (v) setTimeout(() => feedback("tap"), 60)
            }}
          />
        }
      >
        {value ? <Spacer /> : null}
        <VStack
          frame={{ width: 26, height: 26 }}
          background={{ style: "#FFFFFF", shape: "circle" }}
          shadow={{ color: "rgba(0,0,0,0.25)", radius: 3, x: 0, y: 1 }}
        />
        {value ? null : <Spacer />}
      </HStack>
    </HStack>
  )

  return (
    <ZStack frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
      <Backdrop pal={pal} />
      <VStack spacing={0} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
        <TopBar pal={pal} title={L("设置", "設定", "Settings")} leftIcon="chevron.left" onLeft={onBack} />
        <ScrollView scrollIndicator="never">
          <VStack spacing={16} padding={{ horizontal: 16, top: 4, bottom: 30 }} frame={{ maxWidth: "infinity" }}>
            <GlassCard pal={pal} padding={22}>
              <Text font={15} foregroundStyle={pal.sub} lineLimit={1}>
                {L("使用偏好", "使用偏好", "Preferences")}
              </Text>

              {row("globe", L("语言", "語言", "Language"), langLabel, "lang")}
              {open === "lang" ? (
                <VStack spacing={0} frame={{ maxWidth: "infinity" }}>
                  {option("简体中文", prefs.lang === "zh", () => onChange({ ...prefs, lang: "zh" as Lang }))}
                  {option("繁體中文", prefs.lang === "tw", () => onChange({ ...prefs, lang: "tw" as Lang }))}
                  {option("English", prefs.lang === "en", () => onChange({ ...prefs, lang: "en" as Lang }))}
                </VStack>
              ) : null}
              {divider}

              {row("circle.lefthalf.filled", L("外观", "外觀", "Appearance"), appearanceLabel, "appearance")}
              {open === "appearance" ? (
                <VStack spacing={0} frame={{ maxWidth: "infinity" }}>
                  {option(L("跟随系统", "跟隨系統", "System"), prefs.appearance === "system", () =>
                    onChange({ ...prefs, appearance: "system" as Appearance }),
                  )}
                  {option(L("浅色", "淺色", "Light"), prefs.appearance === "light", () =>
                    onChange({ ...prefs, appearance: "light" as Appearance }),
                  )}
                  {option(L("深色", "深色", "Dark"), prefs.appearance === "dark", () =>
                    onChange({ ...prefs, appearance: "dark" as Appearance }),
                  )}
                </VStack>
              ) : null}
              {divider}

              {toggleRow("speaker.wave.2.fill", L("音效", "音效", "Sound Effects"), prefs.sound, (v) =>
                onChange({ ...prefs, sound: v }),
              )}
              {divider}

              {row(
                "music.note",
                L("音效风格", "音效風格", "Sound Style"),
                (() => {
                  const pack = SOUND_PACKS.find((x) => x.id === prefs.soundPack) || SOUND_PACKS[0]
                  return L(pack.zh, pack.tw, pack.en)
                })(),
                "sound",
              )}
              {open === "sound" ? (
                <VStack spacing={0} frame={{ maxWidth: "infinity" }}>
                  {SOUND_PACKS.map((pack) => (
                    <HStack
                      key={pack.id}
                      alignment="center"
                      frame={{ maxWidth: "infinity" }}
                      padding={{ leading: 46, vertical: 8 }}
                      overlay={
                        <HitLayer
                          radius={12}
                          action={() => {
                            const next = { ...prefs, sound: true, soundPack: pack.id as SoundPack }
                            onChange(next)
                            setTimeout(() => makeFeedback(next)("win"), 60)
                          }}
                        />
                      }
                    >
                      <Text
                        font={16}
                        foregroundStyle={prefs.soundPack === pack.id ? pal.accent : pal.text}
                        fontWeight={prefs.soundPack === pack.id ? "bold" : "regular"}
                        lineLimit={1}
                      >
                        {L(pack.zh, pack.tw, pack.en)}
                      </Text>
                      <Spacer />
                      {prefs.soundPack === pack.id ? (
                        <Image systemName="checkmark" font={15} fontWeight="bold" foregroundStyle={pal.accent} />
                      ) : null}
                    </HStack>
                  ))}
                </VStack>
              ) : null}
            </GlassCard>

          </VStack>
        </ScrollView>
        {/* 字标固定在底部（滚动区外），不随音效选项展开上下浮动 */}
        <VStack spacing={2} frame={{ maxWidth: "infinity" }} padding={{ horizontal: 16, bottom: 10 }}>
          <BrandMark dark={pal.dark} subColor={pal.sub} />
          <Text font={12} foregroundStyle={pal.faint} multilineTextAlignment="center" frame={{ maxWidth: "infinity" }}>
            {L("小决定 1.5.1 · 18 种玩法，纠结时选一下", "小決定 1.5.1 · 18 種玩法，糾結時選一下", "Little Decision 1.5.1 · 18 ways to decide")}
          </Text>
        </VStack>
      </VStack>
    </ZStack>
  )
}
