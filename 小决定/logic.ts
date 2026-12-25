/** logic.ts — 纯逻辑（可离线测试）：随机、分组、扫雷、卧底词库、早餐菜单 */

export function randInt(min: number, max: number): number {
  const lo = Math.ceil(Math.min(min, max))
  const hi = Math.floor(Math.max(min, max))
  return lo + Math.floor(Math.random() * (hi - lo + 1))
}

export function shuffle<T>(arr: T[]): T[] {
  const out = [...arr]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

export function pickOne<T>(arr: T[]): T | undefined {
  return arr.length ? arr[Math.floor(Math.random() * arr.length)] : undefined
}

/** 解析选项文本：换行 / 中英文逗号 / 顿号分隔，去空去重保序 */
export function parseOptions(text: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of text.split(/[\n,，、;；]+/)) {
    const s = raw.trim()
    if (s && !seen.has(s)) {
      seen.add(s)
      out.push(s)
    }
  }
  return out
}

/** 随机分组：洗牌后轮流发牌，保证各组人数差 ≤1 */
export function makeGroups(names: string[], groupCount: number): string[][] {
  const n = Math.max(1, Math.min(groupCount, names.length || 1))
  const groups: string[][] = Array.from({ length: n }, () => [])
  shuffle(names).forEach((name, i) => groups[i % n].push(name))
  return groups
}

// ---------- 扫雷 ----------
export type MineCell = { mine: boolean; open: boolean; flag: boolean; near: number }

export function makeMineBoard(rows: number, cols: number, mines: number, safeIndex: number): MineCell[] {
  const total = rows * cols
  const safe = new Set<number>([safeIndex])
  const sr = Math.floor(safeIndex / cols)
  const sc = safeIndex % cols
  for (let dr = -1; dr <= 1; dr++)
    for (let dc = -1; dc <= 1; dc++) {
      const r = sr + dr
      const c = sc + dc
      if (r >= 0 && r < rows && c >= 0 && c < cols) safe.add(r * cols + c)
    }
  const spots = shuffle(Array.from({ length: total }, (_, i) => i).filter((i) => !safe.has(i)))
  const mineSet = new Set(spots.slice(0, Math.min(mines, spots.length)))
  const board: MineCell[] = Array.from({ length: total }, (_, i) => ({
    mine: mineSet.has(i),
    open: false,
    flag: false,
    near: 0,
  }))
  for (let i = 0; i < total; i++) {
    const r = Math.floor(i / cols)
    const c = i % cols
    let near = 0
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr
        const cc = c + dc
        if (rr >= 0 && rr < rows && cc >= 0 && cc < cols && board[rr * cols + cc].mine) near++
      }
    board[i].near = near
  }
  return board
}

/** 打开一格（0 周围自动展开），返回新棋盘；踩雷返回 null 标记由调用方判断 cell.mine */
export function openMineCell(board: MineCell[], rows: number, cols: number, index: number): MineCell[] {
  const next = board.map((c) => ({ ...c }))
  const stack = [index]
  while (stack.length) {
    const i = stack.pop() as number
    const cell = next[i]
    if (!cell || cell.open || cell.flag) continue
    cell.open = true
    if (cell.mine || cell.near > 0) continue
    const r = Math.floor(i / cols)
    const c = i % cols
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr
        const cc = c + dc
        if (rr >= 0 && rr < rows && cc >= 0 && cc < cols) stack.push(rr * cols + cc)
      }
  }
  return next
}

// ---------- 谁是卧底词库（原创常用词对：[平民词, 卧底词] 三语） ----------
export type WordPair = { zh: [string, string]; tw: [string, string]; en: [string, string] }
export const UNDERCOVER_WORDS: WordPair[] = [
  { zh: ["豆浆", "豆奶"], tw: ["豆漿", "豆奶"], en: ["Soy milk", "Soy drink"] },
  { zh: ["饺子", "馄饨"], tw: ["餃子", "餛飩"], en: ["Dumplings", "Wontons"] },
  { zh: ["口红", "唇膏"], tw: ["口紅", "護唇膏"], en: ["Lipstick", "Lip balm"] },
  { zh: ["公交车", "地铁"], tw: ["公車", "捷運"], en: ["Bus", "Subway"] },
  { zh: ["钢琴", "电子琴"], tw: ["鋼琴", "電子琴"], en: ["Piano", "Keyboard"] },
  { zh: ["太阳", "月亮"], tw: ["太陽", "月亮"], en: ["Sun", "Moon"] },
  { zh: ["苹果", "梨"], tw: ["蘋果", "梨子"], en: ["Apple", "Pear"] },
  { zh: ["咖啡", "奶茶"], tw: ["咖啡", "奶茶"], en: ["Coffee", "Milk tea"] },
  { zh: ["雨伞", "雨衣"], tw: ["雨傘", "雨衣"], en: ["Umbrella", "Raincoat"] },
  { zh: ["眼镜", "墨镜"], tw: ["眼鏡", "墨鏡"], en: ["Glasses", "Sunglasses"] },
  { zh: ["牙刷", "牙膏"], tw: ["牙刷", "牙膏"], en: ["Toothbrush", "Toothpaste"] },
  { zh: ["篮球", "足球"], tw: ["籃球", "足球"], en: ["Basketball", "Soccer"] },
  { zh: ["冰箱", "空调"], tw: ["冰箱", "冷氣"], en: ["Fridge", "Air conditioner"] },
  { zh: ["小说", "漫画"], tw: ["小說", "漫畫"], en: ["Novel", "Comic"] },
  { zh: ["包子", "馒头"], tw: ["包子", "饅頭"], en: ["Baozi", "Mantou"] },
  { zh: ["手表", "闹钟"], tw: ["手錶", "鬧鐘"], en: ["Watch", "Alarm clock"] },
]

// ---------- 早餐铺菜单 ----------
export type BreakfastItem = { zh: string; tw: string; en: string; price: number }
export const BREAKFAST_MENU: BreakfastItem[] = [
  { zh: "豆浆", tw: "豆漿", en: "Soy milk", price: 3 },
  { zh: "油条", tw: "油條", en: "Fried dough stick", price: 2 },
  { zh: "茶叶蛋", tw: "茶葉蛋", en: "Tea egg", price: 2 },
  { zh: "小笼包", tw: "小籠包", en: "Soup dumplings", price: 10 },
  { zh: "胡辣汤", tw: "胡辣湯", en: "Spicy pepper soup", price: 6 },
  { zh: "煎饼果子", tw: "煎餅果子", en: "Jianbing crepe", price: 8 },
  { zh: "肉夹馍", tw: "肉夾饃", en: "Roujiamo", price: 9 },
  { zh: "小米粥", tw: "小米粥", en: "Millet porridge", price: 4 },
  { zh: "葱油饼", tw: "蔥油餅", en: "Scallion pancake", price: 5 },
  { zh: "豆腐脑", tw: "豆腐腦", en: "Tofu pudding", price: 5 },
  { zh: "生煎包", tw: "生煎包", en: "Pan-fried buns", price: 9 },
  { zh: "牛奶", tw: "牛奶", en: "Milk", price: 4 },
]

// ---------- 扑克 ----------
export const SUITS = ["♠", "♥", "♣", "♦"]
export const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"]
export type PlayingCard = { suit: number; rank: number } // rank 0=A … 12=K，大小按 A 最大另行换算
export function drawCard(exclude: PlayingCard[] = []): PlayingCard {
  for (;;) {
    const card = { suit: randInt(0, 3), rank: randInt(0, 12) }
    if (!exclude.some((c) => c.suit === card.suit && c.rank === card.rank)) return card
  }
}
/** 比大小数值：A 最大，K 次之 … 2 最小 */
export function cardValue(card: PlayingCard): number {
  return card.rank === 0 ? 14 : card.rank + 1
}
