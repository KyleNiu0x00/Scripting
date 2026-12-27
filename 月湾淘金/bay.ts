import { C, grad, glow, line, oval, path, poly, random, rect, star, box, world } from './paint'

// Dusk, sea glass, wisteria, amber, aurora.
const palettes = [
  ['#304899','#9c89df','#ffcaa8','#5a60a5','#323e80','#213469','#18203f','#111831','#26436b'],
  ['#17658a','#45c2be','#ffebc1','#308a9d','#165c7a','#163b56','#123040','#0e2137','#195666'],
  ['#593c9c','#c375c9','#ffcbbd','#974f9f','#54377d','#442763','#281b47','#1d163a','#543375'],
  ['#783d72','#ff826b','#ffde97','#bb5d71','#7a385e','#66354a','#351f3a','#25192e','#653452'],
  ['#164982','#52d9cd','#f3f7ad','#4685a4','#264c8d','#233964','#162244','#101b33','#274473'],
]

function pine(c:C, x:number,y:number,h:number,col:string) {
  const b=h*.24
  poly(c,col,[x,y-h, x+b*.7,y-h*.56, x+b*.38,y-h*.6, x+b*.87,y-h*.32, x+b*.46,y-h*.36, x+b,y, x-b,y, x-b*.5,y-h*.35, x-b*.87,y-h*.30,x-b*.4,y-h*.59,x-b*.62,y-h*.56])
}
function skyline(c:C, e:number, top:number, colors:string[], level:number) {
  const rand = random(138+level*7)
  const [dark,mid,light,peak,foothill] = colors
  const g=c.createLinearGradient(0,top,0,-3)
  g.addColorStop(0,'#101932'); g.addColorStop(.39,dark); g.addColorStop(.71,mid); g.addColorStop(1,light)
  rect(c,g,-e,top-2,e*2,5-top)
  for(let i=0;i<Math.min(100,e*.42);i++) {
    const x=(rand()*2-1)*e, y=top+rand()*(-25-top)
    if (i%11===0) star(c,x,y,2+rand()*2,'#e5edff')
    else oval(c,i%3?'rgba(205,243,255,0.7)':'rgba(255,222,193,0.9)',x,y,.4+rand()*.72)
  }
  const moonX=-110, moonY=-82
  glow(c,moonX,moonY,57,'rgba(255,220,152,0.48)')
  // A pair of curves carves the crescent, leaving a real opening to the sky.
  c.save(); c.translate(moonX,moonY); c.rotate(-.27)
  c.beginPath(); c.moveTo(4,-17); c.bezierCurveTo(-22,-20,-23,17,0,18)
  c.bezierCurveTo(9,19,16,13,18,6); c.bezierCurveTo(0,13,-10,-7,4,-17)
  c.closePath(); c.fillStyle='#fff4c3'; c.fill(); c.restore()
  star(c,moonX+8,moonY-8,4,'#fff5b4'); star(c,moonX-25,moonY+2,2,'#fff5b4')
  for (let i=0;i<2;i++) {
    const x=56+i*88, y=-87+i*16
    poly(c,'rgba(232,250,255,0.52)',[x,y,x+34,y-14,x+1,y+1.1]); star(c,x,y,2.6,'white')
  }
  for(let i=0;i<10;i++) {
    const x=(rand()*2-1)*e,y=-22-rand()*48,w=13+rand()*62
    poly(c,'rgba(255,220,215,0.28)',[x-w,y,x+w*.37,y-1.6,x+w,y-1,x+5,y+.6])
  }
  for (let i=-Math.ceil(e/78);i<=Math.ceil(e/78);i++) {
    const x=i*78+6, y=-39-rand()*30
    poly(c,peak,[x-79,1,x-32,y+22,x-22,y+19,x,y,x+29,y+21,x+38,y+23,x+82,1])
    poly(c,foothill,[x,y, x+29,y+21,x+38,y+23,x+82,1,x+10,1,x+16,y+30,x+9,y+24,x+12,y+17])
    poly(c,'rgba(255,216,228,0.74)',[x-25,y+20,x,y,x+19,y+14,x+4,y+7,x-4,y+15,x-7,y+11])
  }
  poly(c,foothill,[-e,-30,-145,-38,-79,-16,-41,-22,0,-10,52,-15,129,-35,e,-34,e,2,-e,2])
  for (let i=0;i<45;i++) {
    const x=rand()*e*2-e, y=-6-Math.min(10,Math.abs(x)*.05)
    pine(c,x,y,8+rand()*17+Math.abs(x)*.048,'#162953')
  }
  for(const d of [-1,1]) {
    c.save(); c.scale(d,1)
    poly(c,'#0e1a37',[59,2,99,-12,119,-13,150,-20,173,-26,e,-26,e,1])
    for(let i=0;i<9;i++) {
      const x=91+i*13
      pine(c,x,-6-i*1.8,11+rand()*17+i*4,'#0e1a37')
    }
    c.restore()
  }
  for (let i=0;i<32;i++) {
    const x=rand()*e*2-e
    oval(c,i%3?'#ffcf82':'#fff9cc',x,-7-rand()*7-Math.abs(x)*.035,.45+rand()*.7)
  }
}
function crystal(c:C,x:number,y:number,a:number,r:number) {
  c.save(); c.translate(x,y); c.rotate(a); c.scale(r,r)
  poly(c,'#394689',[-.2,0,-.22,-.7,-.08,-1,.18,-.76,.18,0])
  poly(c,'#6e69b8',[-.2,0,-.22,-.7,-.08,-1,-.047,-.65,-.04,0])
  poly(c,'#828ee4',[-.08,-1,.18,-.76,-.047,-.65,-.22,-.7])
  poly(c,'#273464',[-.04,0,.18,-.76,.18,0]); c.restore()
}
function cavern(c:C, e:number, low:number, colors:string[], level:number) {
  const rand=random(75+level*11)
  const [,,,,,neck,shade,abyss,edge] = colors
  const ground=c.createLinearGradient(0,0,0,low)
  ground.addColorStop(0,neck); ground.addColorStop(.36,shade); ground.addColorStop(.74,abyss); ground.addColorStop(1,'#090e23')
  rect(c,ground,-e,0,e*2,low+2)
  // Sedimentary bands and seams recede behind the playable objects.
  for (let i=0;i<7;i++) {
    const y=26+i*61, points:number[]=[]
    for(let x=-e-10;x<e+54;x+=45) points.push(x,y+Math.sin(x/70+i)*24+rand()*21)
    poly(c,'rgba(6,11,30,0.12)',[...points,e,low,-e,low]); line(c,'rgba(110,141,217,0.08)',1.1,points)
  }
  glow(c,0,50,219,'rgba(72,124,203,0.28)')
  for(const d of [-1,1]) {
    c.save(); c.scale(d,1)
    const face = Math.min(204,e)
    for (let y=-4;y<low;y+=52) {
      const x = face-13-rand()*18
      poly(c,shade,[x-3,y+44,x+11,y,x+48,y-9,e+3,y-20,e+3,y+72,x+23,y+84])
      poly(c,'rgba(135,156,239,0.1)',[x+11,y,x+44,y-6,x+22,y+33,x-3,y+44])
      poly(c,'rgba(5,8,23,0.45)',[x+22,y+33,e+4,y+5,e+4,y+74,x+8,y+68])
    }
    for(let i=0;i<3;i++) {
      const y=(d===1?80:146)+i*120
      glow(c,face-9,y-8,52,'rgba(96,103,255,0.29)')
      crystal(c,face-7,y,-.8,24); crystal(c,face-9,y,-.35,35); crystal(c,face-13,y,-1.22,15)
      poly(c,'#131930',[face-34,y+4,face-20,y-4,face+6,y-12,face+8,y+22,face-9,y+29])
    }
    c.restore()
  }
  for (let i=0;i<125;i++) {
    const x=rand()*e*2-e, y=rand()*Math.min(436,low)
    if(i%3) {
      const r=rand()*4+1
      poly(c,i%2?'rgba(100,129,202,0.13)':'rgba(5,9,29,0.36)',[x-r,y, x-r/2,y-r*.86, x+r,y-r, x+r*1.4,y, x,y+r*.35])
    } else oval(c,i%2?'#8a7691':'#536995',x,y,rand()*.85+.35)
  }
  const ledge:number[]=[]
  for(let x=-e;x<e+17;x+=16) ledge.push(x,413-8*Math.cos(x*.045)-rand()*13)
  poly(c,'#101632',[...ledge,e+4,low,-e,low])
  for(let i=0;i<27;i++) {
    const x=(rand()*2-1)*e,y=430+rand()*14
    poly(c,i%2?'#0b1129':'#141e3a',[x-30,y,x-12,y-20,x+5,y-29,x+31,y-23,x+40,y+8])
  }
  rect(c,grad(c,395,low,'rgba(8,13,32,0)','#0a1027','#080e22'),-e,395,e*2,Math.max(0,low-394))
}
function bridge(c:C,e:number) {
  // Suspended timber rail, brass cleats, pendant lamps.
  for(const d of [-1,1]) {
    c.save(); c.scale(d,1)
    for(const x of [62,159]) {
      box(c,'#1e1930',x-3,-24,6,28,2); rect(c,'#a3644b',x-2,-22,2,17)
      rect(c,'#ffb655',x-3,-23,6,2)
    }
    c.beginPath(); c.moveTo(62,-19); c.quadraticCurveTo(111,4,159,-19); c.quadraticCurveTo(180,-12,e,-15)
    c.strokeStyle='#42253b'; c.lineWidth=1.6; c.stroke()
    for(const x of [76,98,122,144]) {
      const t=(x-62)/97,y=-19+46*t*(1-t)
      oval(c,'#fff3b3',x,y+1,1.5); glow(c,x,y+1,9,'rgba(255,168,46,0.55)')
    }
    c.restore()
  }
  rect(c,'#15162a',-e,-6,e*2,15); rect(c,'#5c3440',-e,-3,e*2,9)
  for(let i=-Math.ceil(e/36);i<e/36;i++) {
    rect(c,i%2?'#9c5541':'#ae6449',i*36,-3,35,5)
    rect(c,'#603844',i*36+6,0,13,1); rect(c,'#272339',i*36+26,-5,5,12)
    oval(c,'#e5a65c',i*36+28.5,1,1.1)
  }
  rect(c,'#f5a65e',-e,-6,e*2,2); rect(c,'#70404a',-e,6,e*2,1.5)
  for(const d of [-1,1]) {
    c.save(); c.scale(d,1)
    for (let x=88;x<=e+16;x+=26) {
      poly(c,'#121832',[x-12,9,x-2,11+(x-88)*.13,x+16,15+(x-88)*.24,x+19,8])
    }
    const x=136
    line(c,'#1c172d',2,[x,8,x,24]); glow(c,x,26,49,'rgba(253,134,32,0.46)')
    box(c,'#32233c',x-6,19,12,17,3); box(c,'#ff8b2e',x-4.5,21,9,12,2)
    box(c,'#fff39a',x-3,21,6,10,1); rect(c,'#ffb243',x-6,19,12,1)
    glow(c,x,26,19,'rgba(255,216,90,0.60)'); c.restore()
  }
}
function rover(c:C) {
  const black='#10152c',mint='#5aeaff'
  // Twin stabilizers, a little tracked moon rover and helmet lamp.
  for(const d of [-1,1]) {
    c.save(); c.scale(d,1)
    box(c,black,15,-25,22,21,6); box(c,'#586b8c',18,-23,17,14,5)
    box(c,'#ff9128',23,-18,11,10,3); rect(c,'#ffda63',24,-17,8,2)
    c.restore()
  }
  box(c,black,-28,-53,56,44,18)
  box(c,grad(c,-48,-10,'#fff4bd','#ffc449','#e87916'),-26,-50,52,39,15)
  box(c,'#814434',-24,-42,48,28,14)
  box(c,grad(c,-41,-15,'#31526b','#10213b','#17253e'),-23,-41,46,25,13)
  line(c,'rgba(210,243,255,0.48)',1.2,[-19,-32,-17,-35,-13,-36])
  for (const x of [-9,9]) {
    glow(c,x,-27,10,'rgba(59,254,255,0.36)')
    box(c,mint,x-2.3,-31,4.6,9,2.3); oval(c,'#ecffff',x,-29,1.6,1.9)
    oval(c,'#ea9465',x*1.72,-24,2,1)
  }
  path(c,[-2.4,-24,0,-22.5,2.4,-24]); c.strokeStyle='#70ddd8'; c.lineWidth=1.4; c.stroke()
  c.beginPath(); c.moveTo(-27,-43); c.bezierCurveTo(-25,-74,25,-74,27,-43); c.closePath()
  c.fillStyle=grad(c,-66,-43,'#fff16c','#ffbc20','#ed7716'); c.fill(); c.lineWidth=2.2; c.strokeStyle=black; c.stroke()
  line(c,'#fff68b',3,[-19,-52,-15,-57,-11,-59])
  box(c,'#ffaf22',-30,-46,60,6,3); rect(c,'#ffe578',-27,-46,54,1.5)
  box(c,'#cd6423',-5,-66,10,23,2); rect(c,'#ffeb66',-3,-65,6,13)
  oval(c,black,0,-50,10); oval(c,'#c48746',0,-50,8); oval(c,'#ffeb91',0,-50,6.5); oval(c,'#fffef4',0,-50,5)
  glow(c,0,-50,22,'rgba(255,239,151,0.51)')
  box(c,black,-23,-14,46,14,5); rect(c,'#54637b',-18,-12,36,4)
  for(const x of [-15,15]) oval(c,'#ffd15a',x,-6,2.7)
}
export function paintBay(c:C,w:number,h:number,level:number) {
  if(w<=0||h<=0) return
  const {edge,sky,base}=world(c,w,h), colors=palettes[level % palettes.length]
  skyline(c,edge,sky,colors,level); cavern(c,edge,base,colors,level)
  bridge(c,edge); rover(c)
}
