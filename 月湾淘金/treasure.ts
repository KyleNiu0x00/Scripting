import { Mine, Ore, trace } from './mine'
import { Kind, minerals, HOME } from './levels'
import { C, box, glow, grad, line, oval, poly, rect, star, turn, world } from './paint'

function nugget(c:C, rock:boolean) {
  const [light,shine,mid,base,deep,shade,rim,glint] = rock
    ? ['#95a5bf','#7485a0','#53627d','#404f6a','#2f3b57','#232e47','#111930','#a2b3c9']
    : ['#fff49b','#ffdb3e','#ffb416','#f59313','#df6614','#b14317','#ffbd35','#ffffd4']
  const form=[-19,-4,-11,-15,2,-18,14,-13,20,2,12,14,-1,18,-16,12]
  poly(c,shade,form,'#0b1122',3.6)
  poly(c,base,form,rim,1.4)
  poly(c,mid,[-19,-4,-11,-15,-7,-6,-11,5,-16,12])
  poly(c,light,[-19,-4,-11,-15,2,-18,5,-13,-8,-6])
  poly(c,shine,[2,-18,14,-13,8,-7,-8,-6,5,-13])
  poly(c,light,[8,-7,14,-13,20,2,14,-1])
  poly(c,shine,[-8,-6,8,-7,14,-1,8,7,-11,5]); poly(c,mid,[-11,5,8,7,14,-1,9,11,-3,13])
  poly(c,deep,[-16,12,-11,5,-3,13,-1,18]); poly(c,shade,[-1,18,9,11,20,2,12,14])
  poly(c,deep,[14,-1,20,2,9,11]); poly(c,light,[-19,-4,-16,12,-14,6]); poly(c,glint,[-11,-15,2,-18,-9,-12,-17,-6])
  if (rock) {
    line(c,'#344158',1.1,[-1,-17,-4,-11,1,-7,-3,-3]); line(c,'#273248',1,[8,13,6,8,9,5])
  } else {
    poly(c,'#fff57d',[-8,-6,8,-7,-1,-4,-11,2]); line(c,'#ffd44a',1.4,[1,16,10,13,13,9])
    star(c,-12,-10,4.5,'#fffecf')
  }
}
function diamond(c:C) {
  const p=[-20,-4,-11,-14,11,-14,20,-4,0,18]
  poly(c,'#119dff',p,'#071736',4); poly(c,'#119dff',p,'#68faff',1.7)
  poly(c,'#46eafa',[-20,-4,-11,-14,-8,-4]); poly(c,'#b4ffff',[-11,-14,0,-14,-8,-4])
  poly(c,'#6cfdff',[0,-14,11,-14,8,-4]); poly(c,'#1ec8f9',[-8,-4,0,-14,8,-4]); poly(c,'#e0ffff',[8,-4,11,-14,20,-4])
  poly(c,'#1282ed',[-20,-4,-8,-4,0,18]); poly(c,'#56f4ff',[-8,-4,8,-4,0,18]); poly(c,'#1fbcff',[5,-4,8,-4,0,18])
  poly(c,'#4fe7ff',[15,-4,20,-4,0,18]); line(c,'#c5feff',1.4,[-18,-4,17,-4]); star(c,-10,-10,6,'white')
}
function watch(c:C) {
  oval(c,'#201d4e',0,0,20.5); oval(c,'#fa98e7',0,0,19); oval(c,'#cb5eff',0,0,17)
  oval(c,grad(c,-14,14,'#643aba','#a954de'),0,0,14.6)
  for(const a of [0,1.57,3.14,4.71]) oval(c,'#f9cbff',Math.cos(a)*11.5,Math.sin(a)*11.5,1)
  line(c,'#fff5ff',2.5,[0,-8,0,0,6,4]); oval(c,'#fff5ff',0,0,2)
  star(c,12,-12,5,'white')
}
export function icon(c:C,k:Kind,x:number,y:number,r:number,id=0,halo=false) {
  const stone=k==='stone'
  if (halo && !stone) {
    const light=k==='gem'?'rgba(0,193,255,0.42)':k==='clock'?'rgba(239,96,255,0.38)':'rgba(254,163,5,0.31)'
    glow(c,x,y,2.45*r,light)
  }
  c.save(); c.translate(x,y); c.scale(r/20,r/20)
  if(k==='gem') diamond(c)
  else if(k==='clock') watch(c)
  else { c.rotate(Math.sin(id*73)*.62-.14); nugget(c,stone) }
  c.restore()
}
export function paintOres(c:C,w:number,h:number,ores:Ore[]) {
  world(c,w,h)
  for (const o of ores) icon(c,o.kind,o.x,o.y,minerals[o.kind].r,o.id,true)
}

function claw(c:C,g:Mine) {
  const {angle, length, load} = g, s=Math.sin(angle), v=Math.cos(angle)
  const grab=load ? Math.min(1,(g.destination.distance-length)/17) : 0
  const r=load ? minerals[load.kind].r : 0
  const neck=length-16-r*.26*grab
  c.save(); c.rotate(-angle)
  line(c,'#0b1026',4.5,[0,0,0,neck]); line(c,g.fast?'#91faff':'#e0ac68',2.6,[0,0,0,neck])
  line(c,g.fast?'#e9ffff':'#855339',1.1,[-.52,0,-.52,neck]); c.restore()
  if (load) {
    const x=load.x*(1-grab)+(length+.31*r)*s*grab, y=load.y*(1-grab)+(length+.31*r)*v*grab
    icon(c,load.kind,x,y,r,load.id)
    if (g.fast) {
      for (const d of [-1,1]) line(c,'#7af9ff',2,[x+d*r*1.15+s*13,y+v*13,x+d*r*1.15+s*30,y+v*30])
    }
  }
  c.save(); c.rotate(-angle)
  // Chrome prongs close around the load. Local +Y is always down the cable.
  c.translate(0,neck)
  const spread=13+(r*.84-11)*grab, drop=20+(r*1.12-6)*grab
  for (const d of [-1,1]) {
    c.save(); c.scale(d,1)
    poly(c,'#89accd',[1,1,6,1,spread+3,10,spread+2,drop-4,spread-5,drop,spread-2,drop-6,spread-2,11,2,6],'#122342',2)
    line(c,'#f4ffff',1.7,[5,2,spread+1.6,10,spread+.5,drop-5]); oval(c,'#efffff',spread,11,1.45)
    c.restore()
  }
  box(c,'#0d1833',-7,-6,14,14,4); box(c,g.fast?'#59ecff':'#ffad2c',-5.5,-4.6,11,10,3)
  rect(c,'#fff4a9',-4,-4,8,1.5); oval(c,'#535579',0,1,2.3)
  c.restore()
  oval(c,'#10192d',0,0,12); oval(c,'#7c8499',0,0,9.3); oval(c,'#313d59',0,0,7.2)
  oval(c,g.fast?'#43edff':'#ffb442',0,0,4.5); oval(c,'#fff6c9',-1,-1,2)
}
function particles(c:C,g:Mine) {
  for (let n=0;n<10;n++) {
    const x=Math.sin(n*4.21)*171+Math.sin(g.clock*1.4+n)*7
    const y=386-((n*74+g.clock*10)%364)
    oval(c,n%3?'rgba(221,231,255,0.46)':'rgba(255,207,110,0.76)',x,y,n%3?.85:1.25)
  }
  for(const o of g.ores.items) {
    const light=Math.sin(g.clock*2.6+o.id*3.51)
    if (o.kind==='stone'||light<.78) continue
    const r=minerals[o.kind].r
    star(c,o.x+.61*r,o.y-.7*r,(light-.78)*28,'white')
  }
  if(g.pop) {
    const p=g.pop, t=(g.clock-p.at)/.94
    if(t>=1) return
    c.save(); c.globalAlpha=Math.min(1,(1-t)*3)
    c.textAlign='center'; c.textBaseline='middle'; c.font=20
    c.fillStyle='#110e30'; c.fillText(p.text,p.x,p.y-39*t+1.5)
    c.fillStyle=p.color; c.fillText(p.text,p.x,p.y-39*t)
    for(let i=0;i<9;i++) {
      const a=i*turn/9, radius=9+Math.sqrt(t)*34
      star(c,p.x+Math.cos(a)*radius,p.y-28*t+Math.sin(a)*radius*.8,3.6*(1-t),p.color)
    }
    c.restore()
  }
}
export function paintLive(c:C,w:number,h:number,g:Mine) {
  world(c,w,h); particles(c,g)
  if (g.phase==='aim') {
    const {distance,ore}=trace(g.ores,g.angle)
    const u=Math.sin(g.angle),v=Math.cos(g.angle)
    const max=Math.min(distance, g.level===1 ? 278 : 192)
    for (let z=HOME+12;z<max;z+=12) {
      oval(c,z<120?'rgba(255,243,192,0.84)':'rgba(255,243,192,0.52)',z*u,z*v,1.65-z*.0026)
    }
    if(ore && distance<max+1) {
      const r=minerals[ore.kind].r+6+Math.sin(g.clock*4)*.9
      c.strokeStyle='rgba(255,249,213,0.85)'; c.lineWidth=1.4
      for (let i=0;i<4;i++) {
        const a=i*Math.PI*.5+.48
        c.beginPath(); c.arc(ore.x,ore.y,r,a,a+.61); c.stroke()
      }
    }
  }
  claw(c,g)
}
