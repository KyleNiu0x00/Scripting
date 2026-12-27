// 关卡编号从 1 开始。矿井坐标以卷轴为原点，向下为正。
export const WALL = 195, DEPTH = 398, HOME = 45, REACH = 1.185
export const minerals = {
  flake:   { name: '小金块', r: 13, value: 80, speed: 235 },
  gold:    { name: '金块', r: 20, value: 150, speed: 161 },
  boulder: { name: '大金矿', r: 28, value: 260, speed: 110 },
  gem:     { name: '蓝钻', r: 16, value: 320, speed: 260 },
  clock:   { name: '时光石', r: 15, value: 0, speed: 235 },
  stone:   { name: '岩石', r: 20, value: 10, speed: 86 },
}
export type Kind = keyof typeof minerals
export type Placement = readonly [kind:Kind, x:number, y:number]
export type Stage = Readonly<{
  name:string; target:number; time:number; speed:number; map:readonly Placement[]
}>
const original: Stage[] = [
  { name: '月牙湾', target: 600, time: 45, speed: 1.06, map: [
    ['gold',-128,86], ['flake',83,77], ['stone',149,127], ['gold',-8,135],
    ['gem',-76,179], ['flake',-155,209], ['boulder',93,204], ['stone',-1,242],
    ['clock',-122,281], ['flake',44,302], ['gem',148,286],
    ['boulder',-54,337], ['gold',99,363], ['flake',-159,364],
  ] },
  { name:'薄荷浅滩', target:900, time:45, speed:1.15, map:[
    ['flake',-91,78], ['gold',141,90], ['stone',-157,140], ['gold',33,125],
    ['clock',-52,157], ['boulder',-111,217], ['stone',84,192], ['gem',154,219],
    ['flake',-12,211], ['gem',39,263], ['gold',-53,282], ['flake',-157,298],
    ['boulder',120,321], ['stone',5,353], ['gold',-107,362],
  ] },
  { name:'紫晶深谷', target:1150, time:45, speed:1.24, map:[
    ['gold',-146,92], ['flake',-42,99], ['stone',106,73], ['gem',157,147],
    ['boulder',47,158], ['stone',-98,162], ['gold',-147,223], ['clock',-25,194],
    ['gold',124,234], ['gem',-63,264], ['stone',46,245], ['flake',-134,300],
    ['boulder',-62,352], ['gem',14,319], ['flake',89,302], ['gold',144,357],
  ] },
  { name:'琥珀断层', target:1400, time:42, speed:1.33, map:[
    ['stone',-130,70], ['gold',72,95], ['clock',146,79], ['flake',-55,125],
    ['gold',-161,155], ['stone',11,148], ['gem',112,171], ['boulder',-77,204],
    ['flake',159,236], ['gold',48,232], ['gem',-149,266], ['stone',-16,259],
    ['boulder',106,309], ['gold',-100,334], ['gem',11,354], ['flake',161,363],
  ] },
  { name:'星落之心', target:1650, time:40, speed:1.42, map:[
    ['gold',-137,82], ['stone',-47,90], ['flake',121,71], ['stone',85,145],
    ['gem',-99,146], ['gold',23,116], ['boulder',-149,216], ['clock',153,186],
    ['gold',-27,202], ['gem',36,260], ['stone',-96,278], ['boulder',110,247],
    ['gem',-151,334], ['boulder',-39,330], ['stone',82,334], ['gold',151,357], ['gem',22,374],
  ] },
]

const zones = ['星砂滩','雾松峡','青铜岸','沉月湖','珊瑚渊','雷鸣谷','曜石窟','极光海','天穹心']
export const TOTAL = original.length + 5 * zones.length

// 同一关重玩不变；避免抽点重试或随机生成无解局面。固定格距大于最大矿石直径。
export function stageFor(number:number): Stage {
  if (!Number.isInteger(number) || number < 1 || number > TOTAL)
    throw RangeError(`stageFor: 关卡必须是 1…${TOTAL} 的整数，收到 ${number}`)
  if (number <= original.length) return original[number-1]
  const d = number - original.length, zone = Math.floor((d-1)/5)
  let seed = 7309 * number
  const roll = () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296)
  const slots = Array.from({length:25}, (_,i) => i)
  for (let i=slots.length-1; i>0; i--) {
    const j = Math.floor(roll()*(i+1))
    ;[slots[i],slots[j]] = [slots[j],slots[i]]
  }
  const kinds: Kind[] = ['gem','gem','gem','gem','boulder','boulder','boulder',
    'gold','gold','gold','gold','flake','flake','clock']
  for (let i=0; i<3+Math.ceil(zone/2); i++) kinds.push('stone')
  // 在后段将部分浅层高价值矿与深层普通矿交换，留出浅层切入点。
  for (let i=0; i<Math.floor(zone/2); i++) {
    if (slots[i] < slots[i+7]) [slots[i],slots[i+7]] = [slots[i+7],slots[i]]
  }
  const jitter = () => Math.floor(roll()*11)-5
  const map = kinds.map((kind,i):Placement => {
    const slot = slots[i]
    return [kind, (slot%5-2)*75+jitter(), 91+Math.floor(slot/5)*68+jitter()]
  })
  return {
    name: zones[zone] + '·' + '一二三四五'[(d-1)%5], map,
    target: 1650 + 25*d, time: 40 - Math.floor(d/4), speed: (142+d)/100,
  }
}
