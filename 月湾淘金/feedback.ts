import type { Pulse } from './mine'
const rate=24000
// Frequency sweep in Hz, duration in ms. No downloaded samples, assets or music.
const sweep = {
  cast:[480,125,85], hit:[645,270,55], bank:[860,1190,102], warn:[490,430,54],
  boost:[230,1460,125], win:[620,1380,274], final:[450,2110,440], lose:[360,65,320],
}
export function samples({type,kind,combo=0}:Pulse) {
  let [a,b,ms]=sweep[type]
  if (type==='bank' || type==='hit') {
    if (kind==='stone') [a,b,ms]=type==='hit'?[172,60,90]:[116,62,74]
    else if (kind==='gem') {a*=1.64;b*=1.43}
    else if (kind==='clock') {a=1480;b=type==='bank'?620:2100}
    if (type==='bank') b+=Math.min(4,Math.max(0,combo-1))*96
  }
  const pcm=new Float32Array(rate*ms/1000)
  for(let i=0;i<pcm.length;i++) {
    const p=i/(pcm.length-1), angle=2*Math.PI*i/rate*(a+(b-a)*p/2)
    const env=Math.min(1,i/72)*(1-p)**2
    pcm[i]=env*(.19*Math.sin(angle)+.062*Math.sin(angle*2.37))
  }
  return pcm
}

export class Feedback {
  private engine?:AVAudioEngine
  private player?:AVAudioPlayerNode
  private format?:AVAudioFormat
  private unsubscribe?:()=>void
  private epoch=0
  private serial=Promise.resolve()
  private attached=false
  constructor(private report:(code:string,error:unknown)=>void) {}

  play(event:Pulse,sound:boolean,haptics:boolean) {
    const t=event.type
    if (haptics && t!=='warn') {
      try {
        const fn={cast:'softImpact',hit:'mediumImpact',bank:'lightImpact',boost:'rigidImpact',
          win:'notificationSuccess',final:'notificationSuccess',lose:'notificationWarning'} as const
        HapticFeedback[fn[t]]()
      } catch(e) { this.report('haptic.'+t,e) }
    }
    if (!sound) return
    const epoch=this.epoch
    this.serial=this.serial.then(async()=>{
      if (epoch!==this.epoch) return
      if (!this.player) await this.start()
      if (epoch!==this.epoch) return
      const pcm=await AVAudioPCMBuffer.fromChannels([samples(event)],this.format!)
      const release=()=>pcm.dispose().catch(e=>this.report('audio.buffer',e))
      if (epoch!==this.epoch) return release()
      try {
        const ticket=await this.player!.scheduleBuffer(pcm,{completionType:'dataPlayedBack'})
        ticket.finished.then(out=>{
          if (out.status==='cancelled' && epoch===this.epoch) this.report('audio.cancel',out.reason)
        }).catch(e=>this.report('audio.ticket',e)).finally(release)
      } catch(e) { await release(); throw e }
    }).catch(async e=>{ this.report('audio.'+t,e); await this.close() })
  }
  private async start() {
    const engine=this.engine=await AVAudioEngine.create()
    if (!Device.isMac) await SharedAudioSession.configure({category:'ambient'})
    const player=this.player=await AVAudioPlayerNode.create()
    this.format=new AVAudioFormat({sampleRate:rate,channelCount:1})
    await engine.attach(player)
    this.attached=true
    await engine.connect(player,await engine.getMainMixerNode(),{format:this.format})
    await engine.start()
    await player.play()
    this.unsubscribe=engine.onEvent(e=>{
      if (this.engine===engine && (e.type==='error' || e.state.state==='needsRebuild' || e.state.state==='interrupted')) {
        this.report('audio.'+e.type,e.error?.message ?? e.state.state)
        this.stop()
      }
    })
  }
  // Stop invalidates pending work synchronously; graph changes themselves are serialized.
  stop() {
    ++this.epoch
    this.serial=this.serial.then(()=>this.close()).catch(e=>this.report('audio.stop',e))
    return this.serial
  }
  private async close() {
    const engine=this.engine, player=this.player
    if (!engine) return
    this.engine=this.player=undefined
    this.unsubscribe?.(); this.unsubscribe=undefined
    const fail=(e:unknown)=>this.report('audio.close',e)
    await engine.stop().catch(fail)
    if (player && this.attached) await engine.detach(player).catch(fail)
    this.attached=false
    if (player) await player.dispose().catch(fail)
    await engine.dispose().catch(fail)
  }
}
