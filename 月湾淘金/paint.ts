import type { CanvasRenderingContext } from 'scripting'
export type C = CanvasRenderingContext
export type Ink = C['fillStyle']
export const turn = 2*Math.PI
export function path(c:C, p:number[]) {
  c.beginPath(); c.moveTo(p[0],p[1])
  for (let i=2; i<p.length; i+=2) c.lineTo(p[i],p[i+1])
}
export function poly(c:C, color:Ink, p:number[], edge?:Ink, w=1) {
  path(c,p); c.closePath(); c.fillStyle=color; c.fill()
  if (edge) { c.strokeStyle=edge; c.lineWidth=w; c.stroke() }
}
export function line(c:C, color:Ink, w:number, p:number[]) {
  path(c,p); c.strokeStyle=color; c.lineWidth=w; c.stroke()
}
export function rect(c:C,color:Ink,x:number,y:number,w:number,h:number) {
  c.fillStyle=color; c.fillRect(x,y,w,h)
}
export function oval(c:C,color:Ink,x:number,y:number,r:number,ry=r) {
  c.beginPath(); c.ellipse(x,y,r,ry,0,0,turn); c.fillStyle=color; c.fill()
}
export function box(c:C,col:Ink,x:number,y:number,w:number,h:number,r:number) {
  c.beginPath(); c.moveTo(x+r,y); c.lineTo(x+w-r,y); c.quadraticCurveTo(x+w,y,x+w,y+r)
  c.lineTo(x+w,y+h-r); c.quadraticCurveTo(x+w,y+h,x+w-r,y+h); c.lineTo(x+r,y+h)
  c.quadraticCurveTo(x,y+h,x,y+h-r); c.lineTo(x,y+r); c.quadraticCurveTo(x,y,x+r,y); c.closePath(); c.fillStyle=col; c.fill()
}
export function grad(c:C,y:number,end:number,...colors:string[]) {
  const g=c.createLinearGradient(0,y,0,end)
  colors.forEach((s,i)=>g.addColorStop(i/(colors.length-1),s))
  return g
}
export function glow(c:C,x:number,y:number,r:number,light:string) {
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,light); g.addColorStop(1,'rgba(0,0,0,0)')
  rect(c,g,x-r,y-r,r*2,r*2)
}
export function star(c:C,x:number,y:number,r:number,col:string) {
  poly(c,col,[x,y-r, x+.21*r,y-.2*r, x+.8*r,y, x+.18*r,y+.21*r, x,y+r, x-.18*r,y+.21*r,x-.8*r,y,x-.21*r,y-.2*r])
}
export function random(seed:number) {
  return () => { seed = (Math.imul(seed,1664525) + 1013904223) >>> 0; return seed/4294967296 }
}

// The HUD occupies the safe area; on wide screens the controls move off the playfield.
export function layout(w:number,h:number) {
  const side = w > h*1.24 && w >= 560
  const small = h < 645
  const top = side ? 0 : small ? 96 : 110
  const foot = side ? 0 : small ? 88 : 107
  const k = Math.max(.05, Math.min(w / (side ? 760 : 390), (h-top-foot)/(side ? 492 : 515)))
  const y = side ? (h + (88-398)*k)/2 : h-foot-398*k - Math.max(0,h-top-foot-535*k)*.22
  return {k, y, side, top, foot, small}
}
export function world(c:C,w:number,h:number) {
  const {k,y}=layout(w,h)
  c.translate(w/2,y); c.scale(k,k); c.lineJoin='round'; c.lineCap='round'
  return {edge:w/(2*k)+1, sky:-y/k, base:(h-y)/k}
}
