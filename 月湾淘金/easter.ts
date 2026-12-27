import { Script, type CanvasImageSource } from 'scripting'
import { C, glow, grad, oval, star, turn } from './paint'

let photo:CanvasImageSource | undefined

function pullTab(c:C,rise:number) {
  // Rotate about the rivet, then settle back toward the lid.
  const lift=Math.sin(rise*2.75)
  c.save(); c.translate(1,-41)
  if (rise>.08) oval(c,'#292d2c',-6,0,5*Math.min(1,rise*3),.95)
  c.scale(1,.12+.88*lift)
  c.rotate(1.45-lift*1.12)
  c.beginPath(); c.ellipse(0,-5.4,3.6,4.7,0,0,turn)
  c.strokeStyle='#50575b'; c.lineWidth=2.8; c.stroke()
  c.strokeStyle=grad(c,-11,0,'#ffffff','#acb5ba','#fff9de','#878b8b'); c.lineWidth=1.9; c.stroke()
  oval(c,'#faf5e5',0,0,1.5,1)
  c.restore()
}

function can(c:C,open:number) {
  if (!photo) {
    const filePath=Script.directory+'/assets/jinlibao-can.png'
    const image=UIImage.fromFile(filePath)
    photo=image ? {image} : {filePath}
  }
  c.save(); c.scale(1.08,1.08)
  const rise=Math.min(1,open/.72), tilt=Math.min(1,Math.max(0,(open-.72)/.42))
  c.rotate(-.06*tilt)
  c.save()
  c.shadowColor='rgba(1,4,16,0.72)'; c.shadowBlur=5; c.shadowOffsetY=4
  // 300 × 540 photo, with the visible rim at y = 9 and base at y = 530.
  c.drawImage(photo,-31.25,-44,62.5,112.5)
  c.restore()
  pullTab(c,rise)
  if (rise>.08) {
    const spray=rise*Math.min(1,open/.9)
    for(const [dx,dy,r] of [[-9,-42,1.2],[-2,-47,1.6],[5,-44,1],[11,-39,1.3],[-14,-35,.8]] as [number,number,number][]) {
      oval(c,`rgba(255,246,195,${.72*spray})`,dx,dy-4-spray*18,r,r*.72)
    }
  }
  c.restore()
}

export function paintEaster(c:C,width:number,height:number,time:number) {
  const open=Math.max(0,time)
  const pulse=.72+.18*Math.sin(Math.min(open,2.2)*4.2)
  c.save()
  c.translate(width/2,height/2)
  const scale=Math.min(width/300,height/156)
  c.scale(scale,scale)
  glow(c,0,10,102,`rgba(255,189,61,${.12+Math.min(1,open)*.06})`)
  oval(c,'rgba(4,7,22,0.48)',0,72,67,10)
  can(c,open)
  if (open>.2) {
    c.globalAlpha=Math.min(1,(open-.2)/.45)
    for(const [x,y,r] of [[-42,-37,2],[38,-26,1.5],[-50,14,1.2],[46,23,1.8],[0,-58,1.4]] as [number,number,number][]) {
      star(c,x,y,r*pulse,'#ffe9a6')
    }
  }
  c.restore()
}
