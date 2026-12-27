import { DEPTH, HOME, Kind, minerals, Placement, REACH, stageFor, TOTAL, WALL } from './levels'
export { REACH } from './levels'
export type Pulse = {
  type:'cast'|'hit'|'bank'|'win'|'final'|'lose'|'boost'|'warn'
  kind?:Kind; combo?:number
}

export type Ore = { x:number; y:number; kind:Kind; id:number; radius:number; taken:boolean }
type Trace = {distance:number; ore:Ore|null}
type Phase = 'aim' | 'out' | 'back' | 'won' | 'lost'
type Sheet = 'pause' | 'guide' | null
type Pop = {x:number; y:number; at:number; text:string; color:string}

// 每个圆只加入其两条切线之间的角扇区。区内仍求精确的第一次接触，不存查询结果。
const COUNT = 32
const sector = (a:number) => Math.max(0, Math.min(COUNT-1, Math.floor((a+REACH)*(COUNT/(2*REACH)))))
export class OreField {
  items: Ore[]
  readonly sectors:Ore[][] = []
  constructor(map:readonly Placement[]) {
    if (!Array.isArray(map) || !map.length) throw RangeError('OreField: 矿物列表不能为空')
    for (let i=0; i<COUNT; i++) this.sectors.push([])
    this.items = map.map((item:Placement, id:number) => {
      if (!Array.isArray(item) || item.length!==3) throw TypeError(`OreField: 矿物 #${id} 必须为 [类型,x,y]`)
      const [kind,x,y] = item
      const r = minerals[kind]?.r
      if (!r || !Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x)+r>WALL || y<HOME || y+r>DEPTH)
        throw RangeError(`OreField: 矿物 #${id} ${kind} 坐标 (${x},${y}) 或类型无效`)
      const ore = {kind,x,y,id,radius:r+6,taken:false}
      const a = Math.atan2(x,y), span = Math.asin(ore.radius/Math.hypot(x,y)) + 1e-12
      for (let i=sector(a-span); i<=sector(a+span); i++) this.sectors[i].push(ore)
      return ore
    })
  }
  remove(ore:Ore) {
    const index=this.items.indexOf(ore)
    if (index<0) throw RangeError(`OreField.remove: 矿物 #${ore?.id} 不在本局或已移除`)
    ore.taken = true
    this.items = this.items.slice()
    this.items.splice(index,1)
  }
}
export function trace(field:OreField, angle:number):Trace {
  if (!field?.sectors) throw TypeError('trace: 第一个参数须为 OreField，不是坐标数组')
  if (!Number.isFinite(angle) || Math.abs(angle)>REACH) throw RangeError(`trace: 摆角须在 ±${REACH} 弧度内，收到 ${angle}`)
  const u=Math.sin(angle), v=Math.cos(angle), list=field.sectors[sector(angle)]
  let distance = Math.min((WALL-10)/Math.abs(u), (DEPTH-5)/v), ore:Ore|null = null
  for (let i=0; i<list.length; i++) {
    const o = list[i]
    if (o.taken) continue
    const along=o.x*u+o.y*v, side=o.x*v-o.y*u, r=o.radius
    if (Math.abs(side)>r || along-r>=distance) continue
    const half = Math.sqrt(Math.max(0,r*r-side*side))
    if (along+half<HOME) continue
    const near = Math.max(HOME,along-half)
    if (near<distance) { distance=near; ore=o }
  }
  return {distance,ore}
}

export class Mine {
  private number: number
  private current: ReturnType<typeof stageFor>
  private lastTick: number|null = null
  private fromPause = false
  ores!: OreField
  phase: Phase = 'aim'
  sheet: Sheet = null
  started = false
  clock = 0
  remaining = 0
  angle = -.42
  direction = 1
  length = HOME
  destination: Trace = {distance:HOME, ore:null}
  load: Ore|null = null
  charges = 2
  fast = false
  score = 0
  combo = 0
  bank = 0
  bonus = 0
  record: number
  pop: Pop|null = null
  readonly pulses: Pulse[] = []
  revision = 0
  fault: string|null = null

  constructor(options:{level?:number;record?:number}={}) {
    if (!options || typeof options !== 'object' || Array.isArray(options)) throw TypeError('Mine: 请传入 {level, record}')
    for (const key of Object.keys(options)) if (key!=='record' && key!=='level')
      throw TypeError(`Mine: 不支持参数 ${key}，请使用 level 或 record`)
    const {level=1,record=0} = options
    if (!Number.isSafeInteger(record) || record<0) throw RangeError(`Mine: 最高分必须是非负安全整数，收到 ${record}`)
    this.number = level
    this.current = stageFor(level)
    this.record = record
    this.reset()
  }
  get level() { return this.number }
  get stage() { return this.current }
  get total() { return this.bank + this.score + this.bonus }
  get final() { return this.level === TOTAL }
  get done() { return this.phase === 'won' || this.phase === 'lost' }
  get frozen() { return this.done || this.sheet !== null }
  get seconds() { return Math.max(0, Math.ceil(this.remaining - 1e-9)) }
  get canBoost() { return !this.frozen && this.phase==='back' && !!this.load && !this.fast && this.charges>0 }

  reset() {
    this.ores = new OreField(this.stage.map)
    this.started = this.fromPause = this.fast = false
    this.phase = 'aim'; this.sheet = null; this.fault = null
    this.angle = -.42; this.direction = 1
    this.clock = 0; this.lastTick = null; this.remaining = this.stage.time
    this.score = this.combo = this.bonus = 0
    this.length = HOME; this.load = null; this.destination = {distance:HOME, ore:null}
    this.charges = 2; this.pop = null; this.pulses.length = 0
    this.revision++
  }
  next() {
    if (this.phase !== 'won') return false
    this.bank = this.final ? 0 : this.total
    this.number = this.final ? 1 : this.level+1
    this.current = stageFor(this.level)
    this.reset()
    return true
  }
  open(sheet:Sheet) {
    if (sheet!==null && sheet!=='pause' && sheet!=='guide') throw TypeError('open: 仅接受 pause、guide 或 null')
    if (this.done || this.sheet===sheet) return false
    const back = this.sheet==='guide' && this.fromPause && sheet===null
    this.fromPause = this.sheet==='pause' && sheet==='guide'
    this.sheet = back ? 'pause' : sheet
    this.lastTick = null
    this.revision++
    return true
  }
  deactivate() {
    this.lastTick = null
    if (this.started && !this.frozen) this.open('pause')
  }
  private emit(type:Pulse['type'], kind?:Kind) {
    this.pulses.push({type,kind,combo:this.combo})
    this.revision++
  }
  cast() {
    if (this.frozen || this.phase!=='aim' || this.remaining<=0) return false
    this.destination = trace(this.ores,this.angle)
    this.started = true; this.phase = 'out'
    this.emit('cast')
    return true
  }
  boost() {
    if (!this.canBoost) return false
    this.fast = true; this.charges--
    this.emit('boost')
    return true
  }
  private grab() {
    this.phase = 'back'
    this.load = this.destination.ore
    if (this.load) {
      this.ores.remove(this.load)
      this.emit('hit',this.load.kind)
    } else { this.combo=0; this.revision++ }
  }
  private unload() {
    const o = this.load
    this.load = null; this.fast = false; this.phase = 'aim'
    if (!o) { this.revision++; return }
    let text:string, color:string
    if (o.kind==='clock') {
      this.remaining += 5
      text = '+5 秒'; color = '#ffb9ea'
    } else {
      const extra = o.kind==='stone' ? 0 : Math.min(4,this.combo)*20
      this.combo = o.kind==='stone' ? 0 : this.combo+1
      const value = minerals[o.kind].value + extra
      this.score += value
      text = '+' + value
      color = o.kind==='gem' ? '#78faff' : o.kind==='stone' ? '#d0d8e9' : '#ffde68'
    }
    this.pop = {x:this.angle<0?-63:63, y:68, at:this.clock, text,color}
    this.emit('bank',o.kind)
    if (this.score>=this.stage.target) {
      this.phase = 'won'
      this.bonus = Math.floor(this.remaining + 1e-9)*5
      this.emit(this.final?'final':'win')
    }
    this.record = Math.max(this.record,this.total)
  }
  // Canvas 时间以秒为单位。按边界拆帧，零秒前出发的最后一钩仍能结算。
  tick(time:number) {
    if (this.frozen) return
    const delta = Number.isFinite(time) ? time - (this.lastTick ?? time) : NaN
    if (!Number.isFinite(delta) || time<0 || delta<0 || (delta>1 && this.started)) {
      this.fault = `clock: 当前=${time} 上帧=${this.lastTick} 间隔=${delta}`
      this.open('pause')
      return
    }
    this.lastTick = time
    if (!delta) return
    let rest = Math.min(delta,1)
    if (!this.started) {
      this.clock+=rest
      this.swing(rest)
      return
    }
    const old = this.seconds
    do {
      const phase = this.phase
      let dt = rest, arrived = false
      if (phase==='aim') {
        dt = Math.min(this.remaining,rest)
        this.swing(dt)
      } else {
        const out = phase==='out', end = out ? this.destination.distance : HOME
        const speed = out ? 430 : -(this.fast ? 540 : this.load ? minerals[this.load.kind].speed : 400)
        const length = this.length + speed*rest
        arrived = out ? length>=end : length<=end
        if (arrived) dt = Math.min(rest,(end-this.length)/speed)
        this.length = arrived ? end : length
      }
      this.clock += dt; rest -= dt; this.remaining -= dt
      if (this.remaining<1e-9) this.remaining=0
      if (arrived) {
        if (phase==='out') this.grab()
        else this.unload()
      }
      if (this.phase==='aim' && (this.remaining<=0 || !this.ores.items.length)) {
        this.phase='lost'; this.emit('lose')
      }
    } while (rest>0 && !this.done)
    const now = this.seconds
    if (old!==now) {
      this.revision++
      if (!this.done && now>0 && now<=5 && now<old) this.emit('warn')
    }
  }
  private swing(dt:number) {
    this.angle += this.current.speed*this.direction*dt
    if (Math.abs(this.angle)>=REACH) {
      this.direction = this.angle>0 ? -1 : 1
      this.angle = Math.sign(this.angle)*(2*REACH-Math.abs(this.angle))
    }
  }
}
