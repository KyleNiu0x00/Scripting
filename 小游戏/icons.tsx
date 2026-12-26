/**
 * icons.tsx — 20 个游戏图标全部用 Canvas 代码原创重绘
 * 统一语言：彩色玻璃球底（渐变 + 高光 + 细描边）+ 白色几何图形，
 * 不使用任何原作素材，也不使用 SF Symbols 冒充。
 * 结构与 Canvas API 沿用小决定 icons.tsx（已真机验证的写法）。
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

/** 折线（拐点补圆，避免尖角） */
function polyline(ctx: Ctx, pts: [number, number][], color = "#FFFFFF", lw = 12) {
  for (let i = 0; i < pts.length - 1; i++)
    line(ctx, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], color, lw)
  for (const [x, y] of pts) circle(ctx, x, y, lw / 2, color)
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

/** 扇形（Simon 四色盘用） */
function sector(ctx: Ctx, cx: number, cy: number, r: number, a0: number, a1: number, fill: string) {
  ctx.beginPath()
  ctx.moveTo(cx, cy)
  ctx.arc(cx, cy, r, a0, a1)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}

/** 六角雪花 */
function snowflake(ctx: Ctx, cx: number, cy: number, r: number, color = "#FFFFFF", lw = 4) {
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 2
    const ex = cx + r * Math.cos(a)
    const ey = cy + r * Math.sin(a)
    line(ctx, cx, cy, ex, ey, color, lw)
    for (const s of [-0.6, 0.6]) {
      const bx = cx + r * 0.62 * Math.cos(a)
      const by = cy + r * 0.62 * Math.sin(a)
      line(ctx, bx, by, bx + r * 0.34 * Math.cos(a + s), by + r * 0.34 * Math.sin(a + s), color, lw - 1)
    }
  }
  circle(ctx, cx, cy, lw * 0.9, color)
}

const W = "#FFFFFF"
const W70 = "rgba(255,255,255,0.72)"
const W45 = "rgba(255,255,255,0.45)"
const DARK = "#2B2B33"

function glyph(ctx: Ctx, id: string) {
  switch (id) {
    case "mines": {
      // 雷体 + 八向刺 + 引线火花
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + Math.PI / 8
        line(ctx, 48 + 20 * Math.cos(a), 56 + 20 * Math.sin(a), 48 + 30 * Math.cos(a), 56 + 30 * Math.sin(a), DARK, 7)
      }
      circle(ctx, 48, 56, 23, DARK)
      circle(ctx, 40, 48, 6, W)
      // 引线
      ctx.beginPath()
      ctx.moveTo(58, 38)
      ctx.quadraticCurveTo(66, 28, 74, 30)
      ctx.strokeStyle = DARK
      ctx.lineWidth = 5
      ctx.lineCap = "round"
      ctx.stroke()
      star(ctx, 77, 29, 8, "#FFD166")
      break
    }
    case "g2048": {
      // 2x2 数字方块
      const tiles: [number, number, string, string][] = [
        [22, 22, "2", W],
        [52, 22, "0", W70],
        [22, 52, "4", W70],
        [52, 52, "8", "#FFD166"],
      ]
      for (const [x, y, n, fill] of tiles) {
        rrect(ctx, x, y, 26, 26, 7, fill)
        text(ctx, n, x + 13, y + 14, 19, "#B25B00")
      }
      break
    }
    case "snake": {
      // 折线蛇身 + 蛇头吐信 + 苹果
      polyline(ctx, [[26, 70], [26, 48], [48, 48], [48, 68], [66, 68]], W, 13)
      circle(ctx, 26, 70, 4, "rgba(47,191,155,0.8)")
      circle(ctx, 48, 48, 4, "rgba(47,191,155,0.8)")
      circle(ctx, 71, 68, 10, W)
      circle(ctx, 74, 64, 2.6, DARK)
      line(ctx, 80, 70, 86, 70, "#FF5C7A", 3.5)
      line(ctx, 86, 70, 89, 67, "#FF5C7A", 3)
      line(ctx, 86, 70, 89, 73, "#FF5C7A", 3)
      // 苹果
      circle(ctx, 72, 31, 10, "#FF5C7A")
      circle(ctx, 68, 27, 3, W70)
      line(ctx, 72, 22, 75, 16, "#7A4A21", 4)
      ctx.beginPath()
      ctx.ellipse(81, 18, 7, 4, -0.5, 0, Math.PI * 2)
      ctx.fillStyle = "#2FBF9B"
      ctx.fill()
      break
    }
    case "sudoku": {
      // 九宫格 + 数字
      rrect(ctx, 23, 23, 54, 54, 9, W)
      for (const p of [41, 59]) {
        line(ctx, p, 25, p, 75, "rgba(91,140,255,0.55)", 3.5)
        line(ctx, 25, p, 75, p, "rgba(91,140,255,0.55)", 3.5)
      }
      text(ctx, "5", 32, 33, 17, "#2E5FB8")
      text(ctx, "3", 50, 51, 17, "#2E5FB8")
      text(ctx, "9", 68, 69, 17, "#F2604C")
      circle(ctx, 68, 32, 3, "rgba(91,140,255,0.45)")
      circle(ctx, 32, 68, 3, "rgba(91,140,255,0.45)")
      break
    }
    case "sliding": {
      // 3x3 滑块，右下留空 + 移入箭头
      let n = 1
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          const x = 23 + col * 19
          const y = 23 + row * 19
          if (row === 2 && col === 2) {
            rrect(ctx, x, y, 16, 16, 5, "rgba(0,0,0,0.20)")
          } else {
            rrect(ctx, x, y, 16, 16, 5, n % 2 ? W : W70)
            text(ctx, String(n), x + 8, y + 9, 13, "#6C4BD8")
          }
          n++
        }
      }
      line(ctx, 70, 62, 70, 70, "#FFD166", 4)
      line(ctx, 65, 66, 70, 71, "#FFD166", 4)
      line(ctx, 75, 66, 70, 71, "#FFD166", 4)
      break
    }
    case "gomoku": {
      // 棋盘线 + 黑白子
      for (const p of [28, 43, 57, 72]) {
        line(ctx, 26, p, 74, p, W70, 3)
        line(ctx, p, 26, p, 74, W70, 3)
      }
      circle(ctx, 43, 57, 10, "#17171D", W70, 2)
      circle(ctx, 39, 53, 3, W70)
      circle(ctx, 57, 43, 10, W, "rgba(0,0,0,0.35)", 2)
      circle(ctx, 57, 57, 4, "#FFD166")
      break
    }
    case "whack": {
      // 地鼠探头 + 木槌 + 土丘
      // 木槌（右上斜置）
      line(ctx, 66, 38, 54, 52, "#8A4B12", 7)
      ctx.save(); ctx.translate(71, 29); ctx.rotate(0.65)
      rrect(ctx, -17, -10, 34, 20, 7, "#FFD166")
      line(ctx, -6, -10, -6, 10, "rgba(178,91,0,0.55)", 4)
      line(ctx, 6, -10, 6, 10, "rgba(178,91,0,0.55)", 4)
      ctx.restore()
      // 土丘
      ctx.beginPath()
      ctx.ellipse(46, 76, 31, 13, 0, Math.PI, 0)
      ctx.closePath()
      ctx.fillStyle = "#7A4A21"
      ctx.fill()
      // 地鼠头
      circle(ctx, 32, 40, 7, W70)
      circle(ctx, 60, 40, 7, W70)
      circle(ctx, 32, 40, 3.5, "#FF9EB0")
      circle(ctx, 60, 40, 3.5, "#FF9EB0")
      circle(ctx, 46, 54, 19, W)
      circle(ctx, 39, 50, 3.2, DARK)
      circle(ctx, 53, 50, 3.2, DARK)
      ctx.beginPath()
      ctx.ellipse(46, 59, 6, 4.5, 0, 0, Math.PI * 2)
      ctx.fillStyle = "#FF8FA8"
      ctx.fill()
      rrect(ctx, 42, 64, 8, 8, 2, W, "rgba(0,0,0,0.25)", 2)
      break
    }
    case "schulte": {
      // 5x5 方格 + 高亮格 + 起始数字
      rrect(ctx, 23, 23, 54, 54, 9, W)
      rrect(ctx, 44.6, 34.8, 10.8, 10.8, 3, "#FF9A5C")
      for (let i = 1; i < 5; i++) {
        const p = 23 + i * 10.8
        line(ctx, p, 25, p, 75, "rgba(46,155,255,0.5)", 2.5)
        line(ctx, 25, p, 75, p, "rgba(46,155,255,0.5)", 2.5)
      }
      text(ctx, "1", 28.5, 29.5, 12, "#1B6FC4")
      text(ctx, "25", 71, 72, 11, "#1B6FC4")
      break
    }
    case "colormem": {
      // Simon 四色盘 + 白色中心
      const cols = ["#FF5C7A", "#FFD166", "#2FBF9B", "#5B8CFF"]
      for (let i = 0; i < 4; i++) {
        const a0 = (i * Math.PI) / 2 - Math.PI / 2 + 0.07
        const a1 = ((i + 1) * Math.PI) / 2 - Math.PI / 2 - 0.07
        sector(ctx, 50, 50, 29, a0, a1, cols[i])
      }
      circle(ctx, 50, 50, 10, W)
      circle(ctx, 50, 50, 4, "#FF7AC3")
      break
    }
    case "tictactoe": {
      // 井字格 + X 与 O
      line(ctx, 38, 25, 38, 75, W, 6)
      line(ctx, 62, 25, 62, 75, W, 6)
      line(ctx, 25, 38, 75, 38, W, 6)
      line(ctx, 25, 62, 75, 62, W, 6)
      line(ctx, 28, 28, 35, 35, "#FFD166", 6)
      line(ctx, 35, 28, 28, 35, "#FFD166", 6)
      circle(ctx, 69, 69, 7, undefined, "#8AD6FF", 6)
      circle(ctx, 50, 50, 3.5, W70)
      break
    }
    case "guessnum": {
      // 放大镜 + 问号
      line(ctx, 61, 61, 78, 78, "#FFD166", 10)
      circle(ctx, 44, 44, 23, "rgba(255,255,255,0.22)", W, 7)
      text(ctx, "?", 44, 46, 36, W)
      break
    }
    case "reversi": {
      // 棋盘线 + 黑白四子
      for (const p of [32, 50, 68]) {
        line(ctx, 24, p, 76, p, W45, 3)
        line(ctx, p, 24, p, 76, W45, 3)
      }
      circle(ctx, 41, 41, 10, "#17171D", W70, 2)
      circle(ctx, 37, 37, 3, W70)
      circle(ctx, 59, 41, 10, W, "rgba(0,0,0,0.30)", 2)
      circle(ctx, 41, 59, 10, W, "rgba(0,0,0,0.30)", 2)
      circle(ctx, 59, 59, 10, "#17171D", W70, 2)
      circle(ctx, 55, 55, 3, W70)
      break
    }
    case "memory": {
      // 两张配对卡（同星图案）
      ctx.save(); ctx.translate(36, 52); ctx.rotate(-0.16)
      rrect(ctx, -17, -25, 34, 50, 7, W70)
      star(ctx, 0, 0, 11, "#E84C6F")
      ctx.restore()
      ctx.save(); ctx.translate(64, 50); ctx.rotate(0.16)
      rrect(ctx, -17, -25, 34, 50, 7, W)
      star(ctx, 0, 0, 11, "#E84C6F")
      ctx.restore()
      break
    }
    case "tetris": {
      // T 形方块 + 底部堆叠
      const block = (x: number, y: number, fill: string) => {
        rrect(ctx, x, y, 15, 15, 3.5, fill)
        rrect(ctx, x + 3, y + 3, 9, 4, 2, W45)
      }
      block(25, 24, "#FFD166")
      block(42, 24, "#FFD166")
      block(59, 24, "#FFD166")
      block(42, 41, "#FF8FA8")
      block(25, 60, "#6FE3D4")
      block(42, 60, W)
      block(59, 60, "#8AD6FF")
      break
    }
    case "match3": {
      // 三颗同色糖果连成一排 + 消除火花
      star(ctx, 50, 27, 9, "#FFD166")
      star(ctx, 26, 36, 6, W)
      star(ctx, 74, 36, 6, W)
      for (const x of [29, 50, 71]) {
        circle(ctx, x, 60, 14, "#FF5C7A", W, 4)
        ctx.beginPath()
        ctx.arc(x, 60, 7.5, Math.PI * 0.15, Math.PI * 1.25)
        ctx.strokeStyle = W70
        ctx.lineWidth = 4
        ctx.lineCap = "round"
        ctx.stroke()
        circle(ctx, x - 5, 54, 3, W)
      }
      break
    }
    case "stack": {
      // 叠起的层块 + 顶部待落块与对齐虚引线
      line(ctx, 38, 30, 38, 44, W45, 3.5)
      line(ctx, 66, 30, 66, 44, W45, 3.5)
      rrect(ctx, 38, 16, 28, 13, 4, "#FFD166")
      rrect(ctx, 34, 46, 36, 12, 4, W)
      rrect(ctx, 28, 60, 46, 12, 4, W70)
      rrect(ctx, 22, 74, 56, 12, 4, W45)
      break
    }
    case "pipes": {
      // 折弯水管 + 管内水流 + 出口水滴
      polyline(ctx, [[20, 33], [50, 33], [50, 67], [78, 67]], W, 17)
      polyline(ctx, [[22, 33], [50, 33], [50, 67], [76, 67]], "#7FD8FF", 7)
      // 两端法兰
      rrect(ctx, 16, 22, 8, 22, 4, "#FFD166")
      rrect(ctx, 75, 56, 8, 22, 4, "#FFD166")
      // 阀门轮
      circle(ctx, 50, 33, 6, "#FF5C7A", W, 3)
      // 出口水滴
      ctx.beginPath()
      ctx.moveTo(71, 78)
      ctx.quadraticCurveTo(77, 86, 71, 89)
      ctx.quadraticCurveTo(65, 86, 71, 78)
      ctx.closePath()
      ctx.fillStyle = "#BDEBFF"
      ctx.fill()
      break
    }
    case "snowbro": {
      // 大雪球 + 雪花 + 平台（原创美术，只借玩法意象）
      snowflake(ctx, 70, 29, 13, W, 4)
      snowflake(ctx, 27, 26, 8, W70, 3.5)
      // 平台
      rrect(ctx, 24, 78, 52, 8, 4, W70)
      // 滚动痕
      ctx.beginPath()
      ctx.arc(30, 62, 15, Math.PI * 0.65, Math.PI * 1.35)
      ctx.strokeStyle = W45
      ctx.lineWidth = 4
      ctx.lineCap = "round"
      ctx.stroke()
      // 雪球
      circle(ctx, 47, 58, 22, W)
      ctx.beginPath()
      ctx.arc(52, 62, 16, Math.PI * 0.1, Math.PI * 0.75)
      ctx.strokeStyle = "rgba(127,216,255,0.85)"
      ctx.lineWidth = 5
      ctx.lineCap = "round"
      ctx.stroke()
      circle(ctx, 39, 49, 5, "rgba(190,235,255,0.9)")
      star(ctx, 58, 44, 6, "#BDEBFF")
      break
    }
    case "dig": {
      // 钻头车意象：旋转钻头 + 金币 + 土层（原创几何）
      // 土层
      rrect(ctx, 18, 68, 64, 7, 3.5, W45)
      rrect(ctx, 26, 80, 48, 7, 3.5, W45)
      // 钻头（朝下锥体 + 螺纹）
      ctx.beginPath()
      ctx.moveTo(34, 30)
      ctx.lineTo(66, 30)
      ctx.lineTo(50, 66)
      ctx.closePath()
      ctx.fillStyle = W
      ctx.fill()
      line(ctx, 39, 40, 61, 40, "rgba(184,92,30,0.75)", 4)
      line(ctx, 43, 50, 57, 50, "rgba(184,92,30,0.75)", 4)
      // 车身
      rrect(ctx, 30, 18, 40, 13, 6, W)
      circle(ctx, 50, 24.5, 4.5, "#B85C1E")
      // 金币
      circle(ctx, 76, 34, 10, "#FFD93D", "#D9930D", 3)
      text(ctx, "¥", 76, 35, 12, "#9A6200")
      star(ctx, 24, 30, 6, "#FFE9A8")
      break
    }
    case "arrow": {
      // 箭头逃脱意象：三支折线箭头朝不同方向（原创几何）
      polyline(ctx, [[24, 78], [24, 44], [52, 44]], W, 7)
      ctx.beginPath(); ctx.moveTo(66, 44); ctx.lineTo(50, 35); ctx.lineTo(50, 53); ctx.closePath(); ctx.fillStyle = W; ctx.fill()
      polyline(ctx, [[76, 24], [76, 58], [52, 58]], W70, 7)
      ctx.beginPath(); ctx.moveTo(38, 58); ctx.lineTo(54, 49); ctx.lineTo(54, 67); ctx.closePath(); ctx.fillStyle = W70; ctx.fill()
      polyline(ctx, [[40, 88], [64, 88], [64, 72]], "#FFD93D", 7)
      ctx.beginPath(); ctx.moveTo(64, 58); ctx.lineTo(55, 74); ctx.lineTo(73, 74); ctx.closePath(); ctx.fillStyle = "#FFD93D"; ctx.fill()
      break
    }
    default:
      // 未知 id 兜底：白圆 + 星
      circle(ctx, 50, 50, 25, W)
      star(ctx, 50, 51, 14, "#FFB020")
  }
}

export function GameIcon({ id, size = 62 }: { id: string; size?: number }) {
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
        ctx.shadowBlur = 5
        ctx.shadowOffsetY = 3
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
