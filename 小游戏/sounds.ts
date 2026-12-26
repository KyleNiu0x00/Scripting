/**
 * sounds.ts — 5 种轻快音效风格，运行时合成 WAV（无二进制资源文件）
 * 首次播放时合成并缓存到文稿目录 xiaoyouxi/sounds/，之后直接播放缓存。
 */

import { Path } from "scripting"

declare const Data: any
declare const FileManager: any

const SR = 22050

type PackCfg = { m: number; tapSlide: number; popSlide: number }
const PACKS: Record<string, PackCfg> = {
  bell: { m: 1.35, tapSlide: -5000, popSlide: 2200 },
  marimba: { m: 0.72, tapSlide: -1500, popSlide: 900 },
  drops: { m: 1.0, tapSlide: -2600, popSlide: -1800 },
  bubble: { m: 0.85, tapSlide: 2400, popSlide: 3400 },
  sparkle: { m: 1.6, tapSlide: 1800, popSlide: 3000 },
}

function tone(style: string, freq: number, dur: number, vol: number, slide: number): number[] {
  const n = Math.floor(SR * dur)
  const out: number[] = []
  for (let i = 0; i < n; i++) {
    const t = i / SR
    const f = freq + slide * t
    const ph = 2 * Math.PI * f * t
    let v: number, decay: number
    if (style === "bell") { v = Math.sin(ph) + 0.45 * Math.sin(2 * ph) + 0.18 * Math.sin(3.01 * ph); decay = 2.2 }
    else if (style === "marimba") { v = Math.sin(ph) + 0.25 * Math.sin(4 * ph); decay = 7 }
    else if (style === "drops") { v = Math.sin(ph); decay = 4 }
    else if (style === "bubble") { v = Math.sin(ph) + 0.2 * Math.sin(2 * ph); decay = 3.5 }
    else { v = (2 / Math.PI) * Math.asin(Math.sin(ph)); decay = 3 }
    out.push(v * vol * Math.exp((-decay * t) / dur))
  }
  return out
}

function seq(style: string, notes: [number, number, number, number][]): number[] {
  const out: number[] = []
  for (const [f, d, v, sl] of notes) out.push(...tone(style, f, d, v, sl))
  return out
}

function synth(pack: string, kind: string): number[] {
  const cfg = PACKS[pack] || PACKS.bell
  const m = cfg.m
  switch (kind) {
    case "tap": return seq(pack, [[1500 * m, 0.14, 0.4, cfg.tapSlide]])
    case "pop": return seq(pack, [[560 * m, 0.16, 0.55, cfg.popSlide]])
    case "flip": return seq(pack, [[700 * m, 0.09, 0.4, cfg.popSlide], [1050 * m, 0.14, 0.4, cfg.popSlide]])
    case "spin": {
      const out: number[] = []
      for (let k = 0; k < 12; k++) {
        out.push(...tone(pack, 1400 * m, 0.035, 0.3, 0))
        const gap = Math.floor(SR * (0.035 + k * 0.011))
        for (let i = 0; i < gap; i++) out.push(0)
      }
      return out
    }
    case "win": {
      const base = 659 * m
      return seq(pack, [[base, 0.12, 0.45, 0], [base * 1.25, 0.12, 0.45, 0], [base * 1.5, 0.12, 0.45, 0], [base * 2, 0.3, 0.5, 0]])
    }
    case "boom": {
      const n = Math.floor(SR * 0.45)
      const out: number[] = []
      let seed = 11
      const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 1073741824 - 1 }
      for (let i = 0; i < n; i++) {
        const t = i / SR
        out.push((Math.sin(2 * Math.PI * (130 * m - 90 * t) * t) * 0.75 + rand() * 0.22 * Math.exp(-16 * t)) * Math.exp(-6 * t))
      }
      return out
    }
    case "whoosh": {
      // 箭矢破空声：带通滤波噪声，中心频率先升后降（嗖——），加一丝哨音
      const dur = 0.38
      const n = Math.floor(SR * dur)
      const out: number[] = []
      let seed = 29
      const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 1073741824 - 1 }
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0, ph = 0
      for (let i = 0; i < n; i++) {
        const t = i / SR
        const u = i / n
        const fc = (450 + 2800 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.15)), 1.6)) * Math.sqrt(m)
        const w = (2 * Math.PI * fc) / SR
        const alpha = Math.sin(w) / (2 * 1.1)
        const a0 = 1 + alpha
        const b0 = alpha / a0, b2 = -alpha / a0
        const a1 = (-2 * Math.cos(w)) / a0, a2 = (1 - alpha) / a0
        const x = rand()
        const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2
        x2 = x1; x1 = x; y2 = y1; y1 = y
        const env = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 1.5)
        ph += (2 * Math.PI * (1600 + 1900 * Math.sin(Math.PI * u)) * Math.sqrt(m)) / SR
        out.push((y * 1.7 + Math.sin(ph) * 0.04) * env * 0.6)
      }
      return out
    }
    default: return seq(pack, [[330 * m, 0.13, 0.4, -400], [262 * m, 0.2, 0.4, -300]])
  }
}

function wavBytes(samples: number[]): Uint8Array {
  const dataLen = samples.length * 2
  const buf = new Uint8Array(44 + dataLen)
  const view = new DataView(buf.buffer)
  const writeStr = (off: number, s: string) => { for (let i = 0; i < s.length; i++) buf[off + i] = s.charCodeAt(i) }
  writeStr(0, "RIFF"); view.setUint32(4, 36 + dataLen, true); writeStr(8, "WAVE")
  writeStr(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true)
  view.setUint16(22, 1, true); view.setUint32(24, SR, true); view.setUint32(28, SR * 2, true)
  view.setUint16(32, 2, true); view.setUint16(34, 16, true)
  writeStr(36, "data"); view.setUint32(40, dataLen, true)
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i])) * 32767 * 0.75
    view.setInt16(44 + i * 2, Math.round(v), true)
  }
  return buf
}

/** 返回可播放的音效文件路径（不存在则合成缓存） */
const KINDS = ["tap", "pop", "flip", "spin", "win", "boom", "error", "whoosh"]

export function soundFile(pack: string, kind: string): string {
  const safePack = PACKS[pack] ? pack : "bell"
  const safeKind = KINDS.includes(kind) ? kind : "tap"
  const dir = Path.join(FileManager.documentsDirectory, "xiaoyouxi", "sounds")
  // 文件名带版本：合成算法变更或旧缓存损坏时换名重建
  const file = Path.join(dir, safePack + "_" + safeKind + "_v2.wav")
  let ok = false
  try {
    ok = FileManager.existsSync(file) && FileManager.statSync(file).size > 44
  } catch {}
  if (!ok) {
    // 同步建目录：异步建目录紧接着同步写文件会竞态，首次播放必丢
    if (!FileManager.existsSync(dir)) FileManager.createDirectorySync(dir, true)
    const data = Data.fromUint8Array(wavBytes(synth(safePack, safeKind)))
    if (data) FileManager.writeAsDataSync(file, data)
  }
  return file
}
