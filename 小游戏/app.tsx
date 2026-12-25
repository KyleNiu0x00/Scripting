/**
 * app.tsx — 小游戏首页 + 设置页 + 游戏路由（18 个游戏，Kyle 2026-12-25 全做）
 * 卡片与顶栏用 Liquid Glass 玻璃效果，图标为 icons.tsx 原创重绘。
 */

import { GeometryReader, HStack, Image, Navigation, ScrollView, Spacer, Text, VStack, ZStack, useColorScheme, useMemo, useState } from "scripting"
import { Appearance, Lang, Prefs, SOUND_PACKS, SoundPack, loadPrefs, makeFeedback, makeL, palette, savePrefs } from "./theme"
import { Backdrop, GlassCard, HitLayer, TopBar } from "./ui"
import { BrandMark } from "./brand"
import { GameIcon } from "./icons"
import { G2048Game, MinesGame, SnakeGame } from "./games_a"
import { GomokuGame, SlidingGame, SudokuGame } from "./games_b"
import { ColorMemGame, SchulteGame, TicTacToeGame, WhackGame } from "./games_c"
import { GuessNumGame, MemoryGame, ReversiGame } from "./games_d"
import { Match3Game, StackGame, TetrisGame } from "./games_e"
import { PipesGame, SnowBroGame } from "./games_f"

type ToolDef = { id: string; zh: string; tw: string; en: string }

const GAMES: ToolDef[] = [
  { id: "mines", zh: "扫雷", tw: "掃雷", en: "Minesweeper" },
  { id: "g2048", zh: "2048", tw: "2048", en: "2048" },
  { id: "snake", zh: "贪吃蛇", tw: "貪吃蛇", en: "Snake" },
  { id: "sudoku", zh: "数独", tw: "數獨", en: "Sudoku" },
  { id: "sliding", zh: "数字华容道", tw: "數字華容道", en: "Sliding Puzzle" },
  { id: "gomoku", zh: "五子棋", tw: "五子棋", en: "Gomoku" },
  { id: "whack", zh: "打地鼠", tw: "打地鼠", en: "Whack-a-Mole" },
  { id: "schulte", zh: "舒尔特方格", tw: "舒爾特方格", en: "Schulte Grid" },
  { id: "colormem", zh: "颜色记忆", tw: "顏色記憶", en: "Color Memory" },
  { id: "tictactoe", zh: "井字棋", tw: "井字棋", en: "Tic-Tac-Toe" },
  { id: "guessnum", zh: "猜数字", tw: "猜數字", en: "Guess Number" },
  { id: "reversi", zh: "黑白棋", tw: "黑白棋", en: "Reversi" },
  { id: "memory", zh: "记忆配对", tw: "記憶配對", en: "Memory Match" },
  { id: "tetris", zh: "俄罗斯方块", tw: "俄羅斯方塊", en: "Tetris" },
  { id: "match3", zh: "消消乐", tw: "消消樂", en: "Match 3" },
  { id: "stack", zh: "叠罗汉", tw: "疊羅漢", en: "Stack Tower" },
  { id: "pipes", zh: "接水管", tw: "接水管", en: "Pipe Connect" },
  { id: "snowbro", zh: "雪上兄弟", tw: "雪上兄弟", en: "Snow Bros" },
]

export default function App() {
  const dismiss = Navigation.useDismiss()
  const systemScheme = useColorScheme()
  const [prefs, setPrefs] = useState<Prefs>(() => loadPrefs())
  const [route, setRoute] = useState<string>("home")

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
    case "mines": body = <MinesGame {...toolProps} />; break
    case "g2048": body = <G2048Game {...toolProps} />; break
    case "snake": body = <SnakeGame {...toolProps} />; break
    case "sudoku": body = <SudokuGame {...toolProps} />; break
    case "sliding": body = <SlidingGame {...toolProps} />; break
    case "gomoku": body = <GomokuGame {...toolProps} />; break
    case "whack": body = <WhackGame {...toolProps} />; break
    case "schulte": body = <SchulteGame {...toolProps} />; break
    case "colormem": body = <ColorMemGame {...toolProps} />; break
    case "tictactoe": body = <TicTacToeGame {...toolProps} />; break
    case "guessnum": body = <GuessNumGame {...toolProps} />; break
    case "reversi": body = <ReversiGame {...toolProps} />; break
    case "memory": body = <MemoryGame {...toolProps} />; break
    case "tetris": body = <TetrisGame {...toolProps} />; break
    case "match3": body = <Match3Game {...toolProps} />; break
    case "stack": body = <StackGame {...toolProps} />; break
    case "pipes": body = <PipesGame {...toolProps} />; break
    case "snowbro": body = <SnowBroGame {...toolProps} />; break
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
            <TopBar pal={pal} title={L("玩一下", "玩一下", "Play")} leftIcon="gearshape.fill" onLeft={() => { feedback("tap"); setRoute("settings") }} rightIcon="xmark" onRight={() => dismiss()} />
            <VStack frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
            <GeometryReader>
              {(proxy) => {
                // 卡片尺寸按屏宽算死：Button 会把 maxWidth 收缩到内容宽（1.1.0 真机实测成窄胶囊），
                // 所以不用 Button、不用 maxWidth，直接给死宽高 + onTapGesture
                const cardW = Math.floor((proxy.size.width - 32 - 28) / 3)
                const cardH = Math.round(cardW * 1.12)
                return (
                  <ScrollView scrollIndicator="never" scrollBounceBehavior="basedOnSize">
                    <VStack spacing={14} padding={{ horizontal: 16, top: 2, bottom: 30 }} frame={{ maxWidth: "infinity" }}>
                      {chunk(GAMES, 3).map((row, ri) => (
                        <HStack key={ri} spacing={14} alignment="top" frame={{ maxWidth: "infinity" }}>
                          {row.map((tool) => (
                            <VStack
                              key={tool.id}
                              spacing={9}
                              frame={{ width: cardW, height: cardH }}
                              background={{ style: pal.card, shape: { type: "rect", cornerRadius: 26 } }}
                              glassEffect={{ glass: UIGlass.regular().interactive(), shape: { type: "rect", cornerRadius: 26 } } as any}
                              overlay={
                                <HitLayer
                                  radius={26}
                                  width={cardW}
                                  height={cardH}
                                  action={() => {
                                    feedback("tap")
                                    setRoute(tool.id)
                                  }}
                                />
                              }
                            >
                              <VStack spacing={9} frame={{ width: cardW, height: cardH }}>
                                <GameIcon id={tool.id} size={58} />
                                <Text font={15} fontWeight="medium" foregroundStyle={pal.text} lineLimit={1} minScaleFactor={0.75}>
                                  {L(tool.zh, tool.tw, tool.en)}
                                </Text>
                              </VStack>
                            </VStack>
                          ))}
                          {row.length < 3
                            ? Array.from({ length: 3 - row.length }).map((_, i) => (
                                <VStack key={"sp" + i} frame={{ width: cardW, height: cardH }} />
                              ))
                            : null}
                        </HStack>
                      ))}
                    </VStack>
                  </ScrollView>
                )
              }}
            </GeometryReader>
            </VStack>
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
        ? L("白天", "白天", "Light")
        : L("黑夜", "黑夜", "Dark")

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
    <HStack
      alignment="center"
      spacing={14}
      frame={{ maxWidth: "infinity" }}
      padding={{ vertical: 6 }}
      overlay={
        <HitLayer
          radius={12}
          action={() => {
            const v = !value
            set(v)
            // 打开时试听：必须用新 prefs 造 feedback，旧闭包 sound=false 会静音
            if (v) setTimeout(() => makeFeedback({ ...prefs, sound: true })("tap"), 60)
          }}
        />
      }
    >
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
        <ScrollView scrollIndicator="never" scrollBounceBehavior="basedOnSize">
          <VStack spacing={16} padding={{ horizontal: 16, top: 4, bottom: 30 }} frame={{ maxWidth: "infinity" }}>
            <GlassCard pal={pal} padding={22}>
              <HStack frame={{ maxWidth: "infinity" }}>
                <Text font={15} foregroundStyle={pal.sub} lineLimit={1}>
                  {L("使用偏好", "使用偏好", "Preferences")}
                </Text>
                <Spacer />
              </HStack>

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
                  {option(L("白天", "白天", "Light"), prefs.appearance === "light", () =>
                    onChange({ ...prefs, appearance: "light" as Appearance }),
                  )}
                  {option(L("黑夜", "黑夜", "Dark"), prefs.appearance === "dark", () =>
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
                            const next = { ...prefs, soundPack: pack.id as SoundPack }
                            onChange(next)
                            // 只试听新风格，不擅自改音效开关状态
                            setTimeout(() => makeFeedback({ ...next, sound: true })("win"), 60)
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
            {L("小游戏 1.1.0 · 18 个游戏，随时玩一下", "小遊戲 1.1.0 · 18 個遊戲，隨時玩一下", "Little Games 1.1.0 · 18 games in one")}
          </Text>
        </VStack>
      </VStack>
    </ZStack>
  )
}
