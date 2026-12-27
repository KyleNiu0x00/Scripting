import {
  AppEvents, Button, Canvas, GeometryReader, HStack, Image, Navigation,
  Spacer, Text, TimelineCanvas, VStack, ZStack, useEffect, useState,
} from 'scripting'
import { Mine } from './mine'
import { minerals, TOTAL, Kind } from './levels'
import { Session } from './session'
import { paintBay } from './bay'
import { paintLive, paintOres, icon } from './treasure'
import { box, layout, rect } from './paint'
import { paintEaster } from './easter'

const honey = '#ffcb52', mint = '#7bf5ec', fog = '#d4ddf7'
const flexible = {maxWidth:'infinity'} as const
const softPanel = (cornerRadius:number) => ({
  glass: UIGlass.regular().tint('rgba(14,23,62,0.29)'),
  shape: {type:'rect' as const, cornerRadius},
})
type Act = () => void
type Controls = {
  cast: Act; boost: Act; quit: Act; pause: Act; guide: Act; back: Act;
  retry: Act; next: Act; touch: Act; audio: Act; haptics:boolean; sound:boolean; warning:string
}
type Props = {g:Mine; act:Controls; width:number; height:number}

function CircleButton({symbol,label,run}: {symbol:string;label:string;run:Act}) {
  return <Button action={run} buttonStyle="plain" accessibilityLabel={label}>
    <Image systemName={symbol} font={17} fontWeight="bold" foregroundStyle="white"
      frame={{width:44,height:44}} contentShape="circle"
      glassEffect={{glass:UIGlass.regular().interactive(),shape:'circle'}} />
  </Button>
}
function Mineral({kind, size=30}: {kind:Kind; size?:number}) {
  return <Canvas opaque={false} frame={{width:size,height:size}} accessibilityHidden
    draw={(c,s)=>{ c.lineJoin='round'; icon(c,kind,s.width/2,s.height/2,size*.42,0) }}/>
}
function Score({g,slim=false}: {g:Mine;slim?:boolean}) {
  const progress = Math.min(1,g.score/g.stage.target)
  return <VStack spacing={5} alignment="leading">
    <HStack spacing={4}>
      <Text lineLimit={1} minScaleFactor={0.7} monospacedDigit font={slim?20:23} fontWeight="heavy" foregroundStyle="#ffdb71">{String(g.score)}</Text>
      <Text lineLimit={1} minScaleFactor={0.7} monospacedDigit font={slim?13:15} foregroundStyle="#e7efff" fontWeight="semibold">{`/ ${g.stage.target}`}</Text>
    </HStack>
    <Canvas opaque={false} frame={{height:5}} draw={(c,s)=>{
      box(c,'rgba(219,234,255,0.26)',0,0,s.width,5,2.5)
      if(progress>0) box(c,honey,0,0,Math.max(5,s.width*progress),5,2.5)
    }} />
  </VStack>
}
function TimerLabel({g,slim=false}:{g:Mine;slim?:boolean}) {
  return <HStack spacing={5} foregroundStyle={g.seconds<=8?'#ffaba1':'#ffffff'}>
    <Image systemName="timer" font={slim?16:19} fontWeight="semibold" />
    <Text monospacedDigit font={slim?20:23} fontWeight="bold">{`${g.seconds}s`}</Text>
  </HStack>
}
function Head({g,act,width,height}:Props) {
  const {small} = layout(width,height), slim=width<376
  return <VStack spacing={small?5:12} padding={{top:small?2:8,horizontal:slim?12:19}}>
    <HStack>
      <CircleButton symbol="xmark" label="退出游戏" run={act.quit}/>
      <Spacer />
      <HStack spacing={9}>
        <Image systemName="sparkle" font={12} foregroundStyle={honey}/>
        <Text fontWeight="heavy" font={small?21:24} kerning={2} foregroundStyle="white">月湾淘金</Text>
        <Image systemName="sparkle" font={12} foregroundStyle={honey}/>
      </HStack>
      <Spacer />
      <CircleButton symbol="pause.fill" label="暂停" run={act.pause}/>
    </HStack>
    <HStack spacing={slim?6:10} padding={{horizontal:slim?11:16,vertical:small?8:12}}
      glassEffect={softPanel(24)}>
      <Mineral kind="gold" size={slim?26:34}/>
      <HStack frame={{width:Math.min(slim?91:121,Math.max(76,width*.26))}}><Score g={g} slim={slim}/></HStack>
      <Spacer minLength={0}/>
      <VStack spacing={2}>
        <Text font={11} fontWeight="semibold" foregroundStyle={fog}>{`第 ${g.level}/${TOTAL} 关`}</Text>
        <Text lineLimit={1} minScaleFactor={0.75} font={slim?13:15} fontWeight="bold" foregroundStyle="white">{g.stage.name}</Text>
      </VStack>
      <Spacer minLength={0}/>
      <TimerLabel g={g} slim={slim}/>
    </HStack>
  </VStack>
}
function hint(g:Mine) {
  if(!g.started) return '看准方向，轻点矿洞或下方按钮开始'
  if(!g.seconds) return '最后一钩，收回后结算'
  if(g.phase==='out') return '抓到矿石后，会自动收回'
  if(g.phase==='back') {
    if (!g.load) return '差一点！等钩爪对准再试'
    const name=minerals[g.load.kind].name
    if(g.fast) return `${name}  ·  闪收中`
    return g.canBoost ? `${name}  ·  点闪收加速回收` : `${name}  ·  正在回收`
  }
  if(g.combo>=1) return `连中 ${g.combo} 次  ·  下一块金矿或蓝钻额外 +${Math.min(g.combo,4)*20}`
  return `再得 ${g.stage.target-g.score} 分过关`
}
function Launch({g,act,w,h}:{g:Mine;act:Controls;w:number;h:number}) {
  const ready=g.phase==='aim'
  return <Button buttonStyle="plain" action={act.cast} accessibilityLabel="下钩" accessibilityHint="沿瞄准线发射钩爪">
    <HStack spacing={8} frame={{width:w,height:h}} contentShape="capsule"
      foregroundStyle={ready?'#382406':'#d5e7ff'} font={ready?19:16} fontWeight="bold"
      glassEffect={{glass:UIGlass.regular().tint(ready?'#ffbf33':'rgba(75,102,158,0.54)').interactive(ready),shape:'capsule'}}>
      <Image systemName={ready?'arrow.down.to.line.compact':g.phase==='out'?'arrow.down':'arrow.up'} />
      <Text>{ready?'下钩':g.phase==='out'?'探矿中':'回收中'}</Text>
    </HStack>
  </Button>
}
function Flash({g,act,w,h}:{g:Mine;act:Controls;w:number;h:number}) {
  return <Button buttonStyle="plain" action={act.boost} accessibilityLabel={`闪收，剩余 ${g.charges} 次`} accessibilityHint="抓住物品后可加速回收">
    <HStack spacing={4} frame={{width:w,height:h}} foregroundStyle={g.canBoost?'#102c3b':g.charges?'#b1d5eb':'#748299'}
      contentShape="capsule" glassEffect={{glass:g.canBoost?UIGlass.regular().tint(mint).interactive():UIGlass.regular(),shape:'capsule'}}>
      <Image systemName="bolt.fill" font={16}/>
      <Text font={15} fontWeight="semibold">{`闪收 ${g.charges}`}</Text>
    </HStack>
  </Button>
}
function Dock({g,act,width,height}:Props) {
  const {small}=layout(width,height), slim=width<375, h=small?50:58
  return <VStack spacing={small?7:13} padding={{bottom:small?6:12}}>
    <Text font={13} fontWeight="medium" foregroundStyle={g.combo>1 && g.phase==='aim'?honey:fog}>{hint(g)}</Text>
    <HStack spacing={slim?8:12}>
      <Button action={act.guide} buttonStyle="plain" accessibilityLabel="玩法与矿石图鉴">
        <HStack spacing={5} frame={{width:slim?63:81,height:h}} contentShape="capsule" foregroundStyle="white"
          glassEffect={{glass:UIGlass.regular().interactive(),shape:'capsule'}}>
          <Image systemName="book.fill" font={15}/><Text font={15} fontWeight="medium">图鉴</Text>
        </HStack>
      </Button>
      <Launch g={g} act={act} w={Math.max(102,Math.min(209,width-(slim?188:243)))} h={h}/>
      <Flash g={g} act={act} w={slim?82:96} h={h}/>
    </HStack>
  </VStack>
}
function SideHUD({g,act,width,height}:Props) {
  const room = Math.max(108,Math.min(164,(width-390*layout(width,height).k)*.5-24))
  return <HStack padding={10}>
    <VStack spacing={14} frame={{width:room}}>
      <HStack><CircleButton symbol="xmark" label="退出游戏" run={act.quit}/><Spacer/><CircleButton symbol="book.fill" label="玩法图鉴" run={act.guide}/></HStack>
      <Spacer minLength={0}/>
      <VStack spacing={12} padding={10} glassEffect={softPanel(20)}>
        <Text font={15} fontWeight="bold">{`第 ${g.level}/${TOTAL} 关`}</Text>
        <Score g={g} slim/>
        <TimerLabel g={g} slim/>
      </VStack>
      <Spacer minLength={0}/>
    </VStack>
    <Spacer/>
    <VStack spacing={12} frame={{width:room}}>
      <CircleButton symbol="pause.fill" label="暂停" run={act.pause}/>
      <Spacer minLength={0}/>
      <Text font={13} foregroundStyle={fog} multilineTextAlignment="center">{hint(g)}</Text>
      <Flash g={g} act={act} w={room} h={48}/>
      <Launch g={g} act={act} w={room} h={53}/>
    </VStack>
  </HStack>
}

function SheetAction({label,run,main=false}: {label:string;run:Act;main?:boolean}) {
  return <Button buttonStyle={main?'glassProminent':'glass'} tint={main?honey:'white'} action={run} buttonBorderShape="capsule">
    <Text frame={flexible} padding={{vertical:6}} foregroundStyle={main?'#372607':'white'} fontWeight="semibold" font={16}>{label}</Text>
  </Button>
}
function Guide({back,short}:{back:Act;short:boolean}) {
  const rows:Kind[]=['flake','gold','boulder','gem','clock','stone']
  return <VStack spacing={short?8:16}>
    <Text font={short?20:24} fontWeight="heavy">矿石图鉴</Text>
    <Text font={14} foregroundStyle={fog} multilineTextAlignment="center">瞄准后轻点下钩，收回才得分。连续抓金块或蓝钻，每次多得 20 分，最多加 80 分。</Text>
    <VStack spacing={short?3:9}>
      {[0,2,4].map(i=><HStack spacing={12} key={i}>
        {rows.slice(i,i+2).map(k=><HStack key={k} spacing={6} frame={flexible}>
          <Mineral kind={k} size={short?27:35}/>
          <VStack alignment="leading" spacing={1} frame={flexible}>
            <Text font={14} fontWeight="semibold">{minerals[k].name}</Text>
            <Text font={12} fontWeight="medium" foregroundStyle={k==='gem'?mint:k==='clock'?'#ffb9ed':honey}>{k==='clock'?'+5 秒':`${minerals[k].value} 分`}</Text>
          </VStack>
        </HStack>)}
      </HStack>)}
    </VStack>
    <Text font={13} foregroundStyle={fog}>空钩或岩石会中断连击。每关有两次闪收，抓到重物后点闪电加速。</Text>
    <SheetAction label="知道了" run={back} main/>
  </VStack>
}
// 与 Kyle 其他脚本同款字标（金线 + 菱形 + 鎏金宋体 + JIANLIBAO）的紧凑版：
// 原生文字排版，不再用手绘多边形笔画。short（横屏矮高）时省略英文副标，
// 总高与旧版一致，面板布局不变。
function BrandMark({short}:{short:boolean}) {
  const gold='#D8B56A', goldLine='rgba(216,181,106,0.45)'
  const rule=<VStack frame={{width:short?58:72,height:1}}
    background={{style:goldLine,shape:{type:'rect',cornerRadius:1}}}/>
  return <VStack spacing={short?3:5} alignment="center" allowsHitTesting={false}
    accessibilityLabel="健力宝鎏金字标">
    <HStack spacing={8} alignment="center" frame={{width:short?150:186}}>
      {rule}
      <Text font={8} foregroundStyle={gold} lineLimit={1}>◆</Text>
      {rule}
    </HStack>
    <Text font={short?23:30} fontWeight="bold" fontDesign="serif" kerning={2}
      foregroundStyle={gold} lineLimit={1}>健 力 宝</Text>
    {short ? null : <Text font={9} fontWeight="medium" foregroundStyle={gold}
      opacity={0.85} lineLimit={1}>J I A N L I B A O</Text>}
  </VStack>
}
function FinalToast({short}:{short:boolean}) {
  return <VStack spacing={short?1:3} alignment="center">
    <TimelineCanvas opaque={false} paused={false}
      frame={{width:short?220:260,height:short?92:122}}
      allowsHitTesting={false} accessibilityLabel="打开一瓶健力宝，请屏幕前的玩家喝"
      draw={(c,s,t)=>paintEaster(c,s.width,s.height,t)}/>
    <Text font={short?11:13} fontWeight="semibold" foregroundStyle="#ffe5a2" multilineTextAlignment="center">
      50 关全通！这瓶健力宝，请屏幕前的你喝
    </Text>
  </VStack>
}
function Panel({g,act,width,height}:Props) {
  const pause=g.sheet==='pause', guide=g.sheet==='guide', won=g.phase==='won', short=height<478
  const title=pause?'已暂停':won?(g.final?`${TOTAL} 关全通！`:'矿脉已探明'):g.seconds?'矿脉已采空':'时间到'
  const summary=pause ? `${g.score} / ${g.stage.target} 分   ·   剩余 ${g.seconds} 秒`
    : won ? `本关 ${g.score} 分   ·   余时奖励 +${g.bonus}` : `本关 ${g.score} 分   ·   还差 ${g.stage.target-g.score} 分`
  const primary=pause?(g.started?'继续游戏':'返回矿洞'):won?(g.final?'再玩一轮':'进入下一关'):'重试本关'
  const pad=short || width<360 ? 14 : 22
  return <ZStack>
    <Canvas opaque={false} ignoresSafeArea draw={(c,s)=>rect(c,'rgba(3,7,23,0.57)',0,0,s.width,s.height)} />
    <VStack spacing={short?4:10} alignment="center">
      <VStack frame={{width:Math.max(208,Math.min(short?396:314,width-2*pad-36))}} padding={pad} glassEffect={softPanel(32)}>
      {guide ? <Guide back={act.back} short={short}/> : <VStack spacing={short?8:15}>
        <HStack spacing={7} foregroundStyle={won?honey:mint} font={14} fontWeight="bold">
          <Image systemName={pause?'pause.fill':won?'trophy.fill':'hourglass'}/>
          <Text>{`第 ${g.level} / ${TOTAL} 关  ·  ${g.stage.name}`}</Text>
        </HStack>
        <Text font={short?24:29} fontWeight="heavy">{title}</Text>
        <VStack spacing={7}>
          <Text font={15} foregroundStyle={fog}>{summary}</Text>
          <Text font={14} foregroundStyle="#ffda74" fontWeight="semibold">{`总分 ${g.total}   ·   最佳 ${g.record}`}</Text>
        </VStack>
        {act.warning ? <Text font={12} foregroundStyle="#ffb9aa">{act.warning}</Text> : null}
        {pause ? <HStack spacing={7} font={14}>
          <Button title="图鉴" buttonStyle="glass" action={act.guide}/>
          <Button title={act.sound?'音效开':'音效关'} buttonStyle="glass" tint={act.sound?mint:fog} action={act.audio}/>
          <Button title={act.haptics?'振动开':'振动关'} buttonStyle="glass" tint={act.haptics?mint:fog} action={act.touch}/>
        </HStack> : null}
        <SheetAction main label={primary} run={pause?act.back:won?act.next:act.retry}/>
        <HStack spacing={10}>
          {pause || won ? <SheetAction label="重玩本关" run={act.retry}/> : null}
          <SheetAction label="退出游戏" run={act.quit}/>
        </HStack>
      </VStack>}
      </VStack>
      {pause || g.done ? <BrandMark short={short}/> : null}
      {won && g.final ? <FinalToast short={short}/> : null}
    </VStack>
  </ZStack>
}

function Field({g,act,width,height}: Props) {
  const side=layout(width,height).side, stage=g.level-1, ores=g.ores.items
  const props={g,act,width,height}
  return <ZStack frame={{width,height}}>
    <Canvas draw={(c,s)=>paintBay(c,s.width,s.height,stage)} allowsHitTesting={false}/>
    <Canvas opaque={false} draw={(c,s)=>paintOres(c,s.width,s.height,ores)} allowsHitTesting={false}/>
    <TimelineCanvas opaque={false} paused={g.frozen} schedule={{minimumInterval:1/60}}
      contentShape="rect" onTapGesture={act.cast} accessibilityLabel="矿洞，轻点下钩"
      draw={(c,s,t)=>{g.tick(t); paintLive(c,s.width,s.height,g)}}/>
    {side ? <SideHUD {...props}/> : <VStack spacing={0}>
      <Head {...props}/><Spacer minLength={0}/><Dock {...props}/>
    </VStack>}
  </ZStack>
}

export function Board({g,act,width,height}:Props) {
  const props={g,act,width,height}
  return <ZStack frame={{width,height}}>
    <ZStack allowsHitTesting={!g.frozen} accessibilityHidden={g.frozen}>
      <Field {...props}/>
    </ZStack>
    {g.frozen ? <Panel {...props}/> : null}
  </ZStack>
}

export default function MoonBay() {
  const dismiss=Navigation.useDismiss()
  const [session]=useState(()=>new Session(Storage))
  const g=session.game
  const [,setRevision]=useState(g.revision)
  function publish() {
    if(session.publish()) setRevision(g.revision)
  }
  useEffect(()=>{
    session.active=true
    const scene=(phase:string)=>{
      session.active=phase==='active'
      if(!session.active) { g.deactivate(); session.suspend(); publish() }
    }
    AppEvents.scenePhase.addListener(scene)
    return ()=>{ AppEvents.scenePhase.removeListener(scene); session.active=false; session.suspend() }
  },[])
  // Keep native side effects and React updates out of the SwiftUI drawing callback.
  useEffect(()=>{
    if(g.frozen) return
    const timer=setInterval(publish,32)
    return ()=>clearInterval(timer)
  },[g.frozen])
  const sheet=g.sheet, done=g.done, level=g.level
  const run=(action:Act)=>()=>{
    if(!session.active || sheet!==g.sheet || done!==g.done || level!==g.level) return
    action(); publish()
  }
  const pause=()=>{g.open('pause');session.suspend()}
  const act:Controls={
    cast:run(()=>g.cast()), boost:run(()=>g.boost()), pause:run(pause),
    quit:run(()=>{
      if(g.started && !g.frozen) pause()
      else {session.active=false;session.suspend().finally(()=>dismiss())}
    }),
    guide:run(()=>{g.open('guide');session.suspend()}), back:run(()=>g.open(null)),
    retry:run(()=>{session.suspend();g.reset()}), next:run(()=>{session.suspend();g.next()}),
    audio:run(()=>session.toggle('sound')), touch:run(()=>session.toggle('haptics')),
    sound:session.sound, haptics:session.haptics, warning:session.warning,
  }
  return <ZStack preferredColorScheme="dark" foregroundStyle="white" fontDesign="rounded" tint="white">
    <Canvas ignoresSafeArea allowsHitTesting={false} draw={(c,s)=>{
      rect(c,'#101932',0,0,s.width,s.height); rect(c,'#080e22',0,s.height/2,s.width,s.height/2)
    }}/>
    <GeometryReader>{({size})=><Board g={g} act={act} {...size}/>}</GeometryReader>
  </ZStack>
}
