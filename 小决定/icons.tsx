/**
 * icons.tsx — 19 个玩法图标全部用 Canvas 代码原创重绘
 * 统一语言：彩色玻璃球底（渐变 + 高光 + 细描边）+ 白色几何图形，
 * 不使用原 App 的 3D 图标素材，也不使用 SF Symbols 冒充。
 */

import { Canvas } from "scripting"
import { TOOL_COLORS } from "./theme"

type Ctx = any

function circle(ctx: Ctx, x: number, y: number, r: number, fill?: string, stroke?: string, lw = 5) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = lw
    ctx.stroke()
  }
}

function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color = "#FFFFFF", lw = 6) {
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.strokeStyle = color
  ctx.lineWidth = lw
  ctx.lineCap = "round"
  ctx.stroke()
}

function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill?: string, stroke?: string, lw = 5) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = lw
    ctx.stroke()
  }
}

function text(ctx: Ctx, s: string, x: number, y: number, size: number, color = "#FFFFFF") {
  ctx.font = size
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillStyle = color
  ctx.fillText(s, x, y)
}

function star(ctx: Ctx, cx: number, cy: number, r: number, fill = "#FFFFFF") {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const x = cx + rad * Math.cos(a)
    const y = cy + rad * Math.sin(a)
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}

const W = "#FFFFFF"
const W70 = "rgba(255,255,255,0.72)"
const W45 = "rgba(255,255,255,0.45)"

function glyph(ctx: Ctx, id: string) {
  switch (id) {
    case "wheel": {
      for (let i = 0; i < 8; i++) {
        const a0 = (i * Math.PI) / 4
        ctx.beginPath()
        ctx.moveTo(50, 50)
        ctx.arc(50, 50, 30, a0, a0 + Math.PI / 4)
        ctx.closePath()
        ctx.fillStyle = i % 2 ? W45 : W
        ctx.fill()
      }
      circle(ctx, 50, 50, 10, "#FFD166")
      break
    }
    case "dice": {
      rrect(ctx, 22, 22, 56, 56, 14, W)
      for (const [x, y] of [[36, 36], [64, 36], [50, 50], [36, 64], [64, 64]])
        circle(ctx, x, y, 6, "#E84C6F")
      break
    }
    case "coin": {
      circle(ctx, 38, 62, 17, W45)
      circle(ctx, 58, 46, 25, "#FFD166", W, 4)
      star(ctx, 58, 46, 13, "#FFF3D6")
      break
    }
    case "drawcard": {
      rrect(ctx, 26, 34, 42, 42, 8, W45)
      rrect(ctx, 34, 24, 42, 42, 8, W)
      star(ctx, 55, 45, 11, "#8B6CFF")
      break
    }
    case "grouping": {
      circle(ctx, 38, 40, 12, W)
      circle(ctx, 64, 40, 12, W70)
      ctx.beginPath(); ctx.arc(38, 74, 17, Math.PI, 0); ctx.closePath(); ctx.fillStyle = W; ctx.fill()
      ctx.beginPath(); ctx.arc(64, 74, 17, Math.PI, 0); ctx.closePath(); ctx.fillStyle = W70; ctx.fill()
      break
    }
    case "breakfast": {
      // 蒸笼：三层横线 + 笼盖弧
      ctx.beginPath(); ctx.arc(50, 42, 28, Math.PI, 0); ctx.closePath(); ctx.fillStyle = W; ctx.fill()
      rrect(ctx, 22, 44, 56, 11, 5, W70)
      rrect(ctx, 22, 58, 56, 11, 5, W45)
      circle(ctx, 50, 22, 6, W)
      line(ctx, 34, 34, 66, 34, "rgba(255,158,79,0.65)", 4)
      break
    }
    case "compare": {
      circle(ctx, 36, 58, 19, W)
      circle(ctx, 66, 42, 19, "#FFD166")
      text(ctx, "3", 36, 59, 26, "#E84C6F")
      text(ctx, "9", 66, 43, 26, "#B25B00")
      break
    }
    case "finger": {
      circle(ctx, 50, 50, 30, undefined, W45, 6)
      circle(ctx, 50, 50, 19, undefined, W70, 6)
      circle(ctx, 50, 50, 8, W)
      break
    }
    case "lots": {
      ctx.save(); ctx.translate(50, 50); ctx.rotate(-0.28)
      rrect(ctx, -32, -17, 64, 34, 9, W)
      star(ctx, 8, 0, 11, "#F2604C")
      line(ctx, -16, -12, -16, 12, "rgba(242,96,76,0.5)", 4)
      ctx.restore()
      break
    }
    case "undercover": {
      // 面具
      ctx.beginPath()
      ctx.moveTo(20, 38)
      ctx.quadraticCurveTo(50, 24, 80, 38)
      ctx.quadraticCurveTo(76, 66, 50, 76)
      ctx.quadraticCurveTo(24, 66, 20, 38)
      ctx.closePath(); ctx.fillStyle = W; ctx.fill()
      circle(ctx, 38, 48, 6, "#6C5CE7")
      circle(ctx, 62, 48, 6, "#6C5CE7")
      text(ctx, "?", 50, 66, 20, "#6C5CE7")
      break
    }
    case "randomnum": {
      text(ctx, "#", 50, 52, 62, W)
      break
    }
    case "pirate": {
      // 木桶
      ctx.beginPath()
      ctx.moveTo(28, 30); ctx.lineTo(72, 30); ctx.lineTo(66, 76); ctx.lineTo(34, 76); ctx.closePath()
      ctx.fillStyle = W; ctx.fill()
      line(ctx, 27, 44, 73, 44, "rgba(201,123,61,0.7)", 5)
      line(ctx, 30, 64, 70, 64, "rgba(201,123,61,0.7)", 5)
      circle(ctx, 44, 54, 4, "#8A4B12"); circle(ctx, 56, 54, 4, "#8A4B12")
      break
    }
    case "flipcard": {
      ctx.save(); ctx.translate(42, 52); ctx.rotate(-0.22)
      rrect(ctx, -19, -27, 38, 54, 7, W70)
      ctx.restore()
      ctx.save(); ctx.translate(60, 50); ctx.rotate(0.18)
      rrect(ctx, -19, -27, 38, 54, 7, W)
      text(ctx, "♥", 0, 2, 30, "#E84C6F")
      ctx.restore()
      break
    }
    case "bottle": {
      // 瓶身 + 瓶颈
      rrect(ctx, 42, 18, 16, 12, 4, "#FFD166")
      ctx.beginPath()
      ctx.moveTo(44, 30); ctx.lineTo(56, 30)
      ctx.quadraticCurveTo(68, 44, 68, 58)
      ctx.quadraticCurveTo(68, 80, 50, 80)
      ctx.quadraticCurveTo(32, 80, 32, 58)
      ctx.quadraticCurveTo(32, 44, 44, 30)
      ctx.closePath(); ctx.fillStyle = W; ctx.fill()
      star(ctx, 50, 60, 9, "#7C4DFF")
      break
    }
    case "score": {
      rrect(ctx, 20, 28, 60, 46, 9, W)
      line(ctx, 20, 44, 80, 44, "rgba(46,155,255,0.55)", 4)
      text(ctx, "2 : 3", 50, 60, 24, "#1B6FC4")
      circle(ctx, 34, 28, 5, "#FFD166"); circle(ctx, 66, 28, 5, "#FFD166")
      break
    }
    case "gun": {
      // 玩具水枪轮廓（圆润卡通，非写实武器）
      rrect(ctx, 20, 34, 46, 18, 9, W)
      rrect(ctx, 62, 38, 16, 10, 5, "#8AD6FF")
      ctx.beginPath()
      ctx.moveTo(34, 52); ctx.lineTo(48, 52); ctx.lineTo(44, 76); ctx.lineTo(30, 76); ctx.closePath()
      ctx.fillStyle = W70; ctx.fill()
      circle(ctx, 32, 43, 6, "#FF8A3D")
      break
    }
    case "collision": {
      line(ctx, 36, 36, 62, 58, W70, 5)
      line(ctx, 66, 32, 54, 62, W70, 5)
      circle(ctx, 34, 34, 13, "#6FE3D4")
      circle(ctx, 68, 30, 11, "#FFD166")
      circle(ctx, 58, 66, 14, W)
      break
    }
    case "helpchoose": {
      rrect(ctx, 28, 20, 44, 60, 9, W)
      for (const y of [38, 54, 70]) {
        line(ctx, 38, y, 44, y + 5, "#12B76A", 5)
        line(ctx, 44, y + 5, 54, y - 6, "#12B76A", 5)
        line(ctx, 58, y, 66, y, "rgba(0,0,0,0.25)", 4)
      }
      break
    }
    case "mines": {
      circle(ctx, 50, 54, 24, "#2B2B33")
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4
        line(ctx, 50 + 24 * Math.cos(a), 54 + 24 * Math.sin(a), 50 + 33 * Math.cos(a), 54 + 33 * Math.sin(a), "#2B2B33", 6)
      }
      circle(ctx, 42, 46, 6, W)
      break
    }
    default:
      circle(ctx, 50, 50, 24, W)
  }
}

export function ToolIcon({ id, size = 62 }: { id: string; size?: number }) {
  const [c1, c2] = TOOL_COLORS[id] || ["#888888", "#BBBBBB"]
  return (
    <Canvas
      frame={{ width: size, height: size }}
      opaque={false}
      draw={(ctx: Ctx, sz: any) => {
        const s = Math.min(sz.width, sz.height) / 100
        ctx.save()
        ctx.scale(s, s)
        // 玻璃球底
        const g = ctx.createLinearGradient(8, 4, 92, 96)
        g.addColorStop(0, c2)
        g.addColorStop(1, c1)
        ctx.beginPath()
        ctx.arc(50, 50, 46, 0, Math.PI * 2)
        ctx.fillStyle = g
        ctx.shadowColor = "rgba(0,0,0,0.35)"
        ctx.shadowBlur = 10
        ctx.shadowOffsetY = 5
        ctx.fill()
        ctx.shadowColor = "rgba(0,0,0,0)"
        ctx.shadowBlur = 0
        ctx.shadowOffsetY = 0
        // 顶部高光（玻璃感）
        ctx.beginPath()
        ctx.ellipse(38, 26, 26, 13, -0.5, 0, Math.PI * 2)
        ctx.fillStyle = "rgba(255,255,255,0.38)"
        ctx.fill()
        // 细描边
        ctx.beginPath()
        ctx.arc(50, 50, 45.5, 0, Math.PI * 2)
        ctx.strokeStyle = "rgba(255,255,255,0.55)"
        ctx.lineWidth = 1.6
        ctx.stroke()
        glyph(ctx, id)
        ctx.restore()
      }}
    />
  )
}
