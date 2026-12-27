import { Mine } from './mine'
import { Feedback } from './feedback'

const keys = { record:'moon-bay.best.v1', haptics:'moon-bay.touch', sound:'moon-bay.sound' }
type Setting = 'sound' | 'haptics'
type Store = {get(key:string):unknown; set(key:string,value:number|boolean):boolean}

// Effects live outside the frame callback. The engine remains usable with no device services.
export class Session {
  readonly game:Mine
  readonly fx = new Feedback((code,error)=>this.report(code,error))
  sound = true
  haptics = true
  active = true
  private saved = 0
  private pending = new Set<keyof typeof keys>()
  private seen = -1
  private audioFault = false
  private storageFault = false
  get warning() {
    if (this.pending.size) return '本机保存失败，退出前将重试'
    if (this.storageFault) return '本机记录读取异常，已使用安全值'
    if (this.audioFault) return '声音或振动不可用，游戏可继续'
    return ''
  }
  constructor(private store:Store) {
    this.saved = this.read('record') ?? 0
    this.haptics = this.read('haptics') ?? true
    this.sound = this.read('sound') ?? true
    this.game = new Mine({record:this.saved})
  }
  private report(code:string,error:unknown) {
    const g=this.game
    if (code.startsWith('read.')) this.storageFault=true
    else if (!code.startsWith('write.') && code!=='clock') this.audioFault=true
    console.error('[MoonBay]',JSON.stringify({code,level:g?.level,phase:g?.phase,score:g?.score,
      seconds:g?.seconds,revision:g?.revision,error:String(error)}))
  }
  private read(key:'record'):number|undefined
  private read(key:Setting):boolean|undefined
  private read(key:keyof typeof keys) {
    try {
      const value=this.store.get(keys[key])
      if (value==null) return undefined
      if (key==='record' ? typeof value==='number' && Number.isSafeInteger(value) && value>=0 : typeof value==='boolean')
        return value as number|boolean
      throw TypeError(`无效类型或值: ${typeof value}`)
    } catch (e) { this.report('read.'+key,e); return undefined }
  }
  private write(key:keyof typeof keys) {
    try {
      if (key==='record') {
        // Re-read before a write: a failed initial read must not let a low score replace a high one.
        const prior=this.store.get(keys.record)
        if (typeof prior==='number' && Number.isSafeInteger(prior) && prior>=this.game.record) {
          this.saved=this.game.record=prior
          this.pending.delete('record')
          return
        }
      }
      const value=key==='record'?this.game.record:this[key]
      if (!this.store.set(keys[key],value)) throw Error('Storage.set 返回 false')
      if (key==='record') this.saved=this.game.record
      this.pending.delete(key)
    } catch (e) { this.pending.add(key); this.report('write.'+key,e) }
  }
  toggle(key:Setting) {
    if (key!=='haptics' && key!=='sound') throw TypeError('toggle: 请传入 sound 或 haptics')
    this[key]=!this[key]
    this.audioFault=false
    this.write(key)
    if (key==='sound' && !this.sound) this.fx.stop()
    if (this[key]) this.fx.play({type:'cast'},key==='sound',key==='haptics')
    this.game.revision++
  }
  publish() {
    const g=this.game
    if (this.seen===g.revision) return false
    this.seen=g.revision
    if (g.fault) { this.report('clock',g.fault); g.fault=null }
    if (g.record>this.saved && !this.pending.has('record')) this.write('record')
    if (this.active && !g.sheet) for (const p of g.pulses) this.fx.play(p,this.sound,this.haptics)
    g.pulses.length=0
    return true
  }
  suspend() {
    const stopped=this.fx.stop()
    for (const key of this.pending) this.write(key)
    if (this.game.record>this.saved && !this.pending.has('record')) this.write('record')
    return stopped
  }
}
