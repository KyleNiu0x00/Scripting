/**
 * theme.ts — 小游戏：偏好、三语、配色与合成音效
 * 语言只有三项：简体中文 / 繁體中文 / English（Kyle 指定，无「跟随系统」）
 * 外观三项：跟随系统 / 浅色 / 深色
 */

import { Path, useState } from "scripting"
import { soundFile } from "./sounds"

declare const FileManager: any

export type Lang = "zh" | "tw" | "en"
export type Appearance = "system" | "light" | "dark"
export type FeedbackKind = "tap" | "spin" | "win" | "pop" | "boom" | "flip" | "error" | "whoosh"

export type SoundPack = "bell" | "marimba" | "drops" | "bubble" | "sparkle"
export const SOUND_PACKS: { id: SoundPack; zh: string; tw: string; en: string }[] = [
  { id: "bell", zh: "清脆铃", tw: "清脆鈴", en: "Clear Bell" },
  { id: "marimba", zh: "木琴跳", tw: "木琴跳", en: "Marimba" },
  { id: "drops", zh: "水滴声", tw: "水滴聲", en: "Water Drops" },
  { id: "bubble", zh: "泡泡音", tw: "泡泡音", en: "Bubbles" },
  { id: "sparkle", zh: "星光闪", tw: "星光閃", en: "Sparkle" },
]

export type Prefs = {
  lang: Lang
  appearance: Appearance
  sound: boolean
  soundPack: SoundPack
}

const PREFS_KEY = "xiaoyouxi.prefs.v1"

export function loadPrefs(): Prefs {
  const def: Prefs = { lang: "zh", appearance: "system", sound: true, soundPack: "bell" }
  try {
    const saved = Storage.get<Partial<Prefs>>(PREFS_KEY, { shared: false }) || {}
    return {
      lang: saved.lang === "tw" || saved.lang === "en" ? saved.lang : "zh",
      appearance:
        saved.appearance === "light" || saved.appearance === "dark" ? saved.appearance : "system",
      sound: typeof saved.sound === "boolean" ? saved.sound : true,
      soundPack: SOUND_PACKS.some((x) => x.id === saved.soundPack)
        ? (saved.soundPack as SoundPack)
        : "bell",
    }
  } catch {
    return def
  }
}

export function savePrefs(p: Prefs) {
  try {
    Storage.set(PREFS_KEY, p, { shared: false })
  } catch {}
}

/** 三语取词：L(简体, 繁體, English) */
export function makeL(lang: Lang) {
  return (zh: string, tw: string, en: string): string =>
    lang === "tw" ? tw : lang === "en" ? en : zh
}
export type L = ReturnType<typeof makeL>

export type Palette = {
  dark: boolean
  bg: string
  bgTop: string
  card: string
  cardStroke: string
  text: string
  sub: string
  faint: string
  accent: string
  accentText: string
  chip: string
  inputBg: string
  glowA: string
  glowB: string
  glowC: string
}

export function palette(dark: boolean): Palette {
  return dark
    ? {
        dark,
        bg: "#060608",
        bgTop: "#181228",
        card: "rgba(255,255,255,0.07)",
        cardStroke: "rgba(255,255,255,0.16)",
        text: "#FFFFFF",
        sub: "rgba(255,255,255,0.62)",
        faint: "rgba(255,255,255,0.38)",
        accent: "#FF9A5C",
        accentText: "#2A1503",
        chip: "rgba(255,255,255,0.10)",
        inputBg: "rgba(255,255,255,0.08)",
        glowA: "rgba(124,92,255,0.34)",
        glowB: "rgba(255,122,89,0.22)",
        glowC: "rgba(64,196,255,0.20)",
      }
    : {
        dark,
        bg: "#F2F0FA",
        bgTop: "#E4DEFF",
        card: "rgba(255,255,255,0.55)",
        cardStroke: "rgba(255,255,255,0.85)",
        text: "#17141F",
        sub: "rgba(23,20,31,0.60)",
        faint: "rgba(23,20,31,0.38)",
        accent: "#D95D27", // 白天加深：白字对比度 2.76→3.79
        accentText: "#FFFFFF",
        chip: "rgba(23,20,31,0.07)",
        inputBg: "rgba(255,255,255,0.65)",
        glowA: "rgba(150,124,255,0.45)",
        glowB: "rgba(255,150,110,0.42)",
        glowC: "rgba(110,205,255,0.42)",
      }
}

/** 玩法配色（原创玻璃图标的底色） */
export const TOOL_COLORS: Record<string, [string, string]> = {
  mines: ["#12B76A", "#6FE3A5"],
  g2048: ["#F5B83D", "#FFE08A"],
  snake: ["#2FBF9B", "#7FE3C3"],
  sudoku: ["#5B8CFF", "#8AD6FF"],
  sliding: ["#8B6CFF", "#C9A7FF"],
  gomoku: ["#3A3A44", "#8A8A93"],
  whack: ["#C97B3D", "#EDB27A"],
  schulte: ["#2E9BFF", "#7FD0FF"],
  colormem: ["#FF7AC3", "#FFB3DC"],
  tictactoe: ["#FF5C7A", "#FF9EB0"],
  guessnum: ["#9B5CFF", "#D0A2FF"],
  reversi: ["#0E7A5F", "#3ECF9B"],
  memory: ["#E84C6F", "#FF8FA8"],
  tetris: ["#6C5CE7", "#A29BFE"],
  match3: ["#FF8A3D", "#FFC46B"],
  stack: ["#00B8A9", "#6FE3D4"],
  pipes: ["#1B9BD8", "#7FD8FF"],
  snowbro: ["#4FB6E8", "#A8E2FF"],
  dig: ["#B85C1E", "#F2A65A"],
  arrow: ["#3F51B5", "#8E9BFF"],
}

/**
 * 音效。音效为本脚本自带合成 WAV（assets/，程序生成、无外部素材），
 * 用 AVPlayer 播放本地文件；失败静默，绝不挡玩法。
 */
const players: any[] = []
let audioReady = false
let audioPromise: Promise<void> | null = null

function ensureAudio(): Promise<void> {
  if (audioReady) return Promise.resolve()
  if (!audioPromise) {
    audioPromise = (async () => {
      try {
        await SharedAudioSession.setCategory("playback", ["mixWithOthers"])
        await SharedAudioSession.setActive(true)
        audioReady = true
      } catch {
        // 失败不锁死，下次播放再试
        audioPromise = null
      }
    })()
  }
  return audioPromise
}

export function makeFeedback(prefs: Prefs) {
  return (kind: FeedbackKind) => {
    if (!prefs.sound) return
    void (async () => {
      try {
        await ensureAudio()
        const file = soundFile(prefs.soundPack, kind)
        // 每次新建播放器：复用旧播放器 setSource 在真机可能静默失败
        const p = new AVPlayer()
        try { p.volume = 1 } catch {}
        if (p.setSource(file)) {
          // 保留引用防连发时旧播放器被回收截断；最多留 8 个
          players.push(p)
          if (players.length > 8) players.splice(0, players.length - 8)
          p.play()
        }
      } catch {}
    })()
  }
}
export type Feedback = ReturnType<typeof makeFeedback>

export type ToolProps = {
  lang: Lang
  pal: Palette
  feedback: Feedback
}

/**
 * 自定义选项自动保存：改动即存 Storage，并写一份 JSON 到文稿目录
 * （打开脚本时已申请文件权限）。下次打开直接读回，不用重新添加。
 */
export function loadSaved<T>(key: string, fallback: T): T {
  try {
    const v = Storage.get<T>("xiaoyouxi.saved." + key, { shared: false })
    if (v === undefined || v === null) return fallback
    // 类型对不上（旧版本脏数据）回默认，防 NaN/崩溃
    if (typeof v !== typeof fallback) return fallback
    if (Array.isArray(fallback) !== Array.isArray(v)) return fallback
    if (fallback && typeof fallback === "object" && !Array.isArray(fallback)) {
      return { ...(fallback as any), ...(v as any) }
    }
    return v
  } catch {
    return fallback
  }
}

export function saveSaved(key: string, value: any) {
  try {
    Storage.set("xiaoyouxi.saved." + key, value, { shared: false })
  } catch {}
  try {
    const dir = Path.join(FileManager.documentsDirectory, "xiaoyouxi")
    if (!FileManager.existsSync(dir)) FileManager.createDirectorySync(dir, true)
    const safeKey = key.replace(/[^a-zA-Z0-9._-]/g, "_")
    FileManager.writeAsStringSync(Path.join(dir, safeKey + ".json"), JSON.stringify(value))
  } catch {}
}

/** 带自动保存的 state：初始读回上次保存，setter 改动即保存 */
export function useSavedState<T>(key: string, fallback: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => loadSaved(key, fallback))
  const set = (v: T) => {
    setValue(v)
    saveSaved(key, v)
  }
  return [value, set]
}
