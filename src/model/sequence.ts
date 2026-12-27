import { Euler, Matrix4 } from 'three'
import { clamp, lerp, mix, rad, type P } from './math'
import { shaped, wallHeight, type Layout } from './layout'
import type { Design, Region } from './recipe'

/** One unit = one design. Integers are exact poses; the final interval
 * returns to the first. The preview and the frame renderer share this clock. */
export const secondsPerDesign=1.2
export const loop=(n:number,length:number)=>((n%length)+length)%length
export function ease(t:number,lo=0,hi=1) {
  const q=clamp((t-lo)/(hi-lo))
  return q*q*(3-2*q)
}
export function playhead(position:number,count:number){
  const x=loop(position,count)
  const from=Math.floor(x),to=(from+1)%count
  const phase=clamp((x-from-0.15)/0.7)
  const t=ease(phase)
  return {position:x,from,to,phase,t,index:phase<0.5?from:to}
}
export type Playhead=ReturnType<typeof playhead>
export function bearing(a:number,b:number,t:number) {
  return a+(loop(b-a+180,360)-180)*t
}
const skew=(r:Region)=>shaped(r)&&r.plan!=='custom'?r.skew:0
const taper=(r:Region)=>shaped(r)&&r.plan!=='custom'?r.taper:0

/** The main section supplies a local frame. The posts sit between terrain and
 * floor, the walls between floor and eaves, the roof above the eaves. */
export function parameters(doc:Design,layout:Layout) {
  const frame=layout.active[0],r=frame.region
  return {
    span:r.span,depth:r.depth,height:wallHeight(r),rise:r.rise,
    skew:skew(r),taper:taper(r),roll:r.roll,pitch:r.pitch,turn:r.turn,
    base:frame.toWorld([0,0,0]),slope:layout.gradient,
    light:doc.lot.light,wind:doc.lot.wind,
  }
}
export type Parameters=ReturnType<typeof parameters>
export function interpolate(a:Parameters,b:Parameters,t:number):Parameters{
  if(t<=0)return a
  if(t>=1)return b
  return {
    span:lerp(a.span,b.span,t),depth:lerp(a.depth,b.depth,t),
    height:lerp(a.height,b.height,t),rise:lerp(a.rise,b.rise,t),
    skew:lerp(a.skew,b.skew,t),taper:lerp(a.taper,b.taper,t),
    roll:lerp(a.roll,b.roll,t),pitch:lerp(a.pitch,b.pitch,t),turn:bearing(a.turn,b.turn,t),
    base:mix(a.base,b.base,t),slope:mix(a.slope,b.slope,t),
    light:bearing(a.light,b.light,t),wind:lerp(a.wind,b.wind,t),
  }
}

export function axes(p:Parameters) {
  return new Matrix4().makeRotationFromEuler(new Euler(p.pitch*rad,p.turn*rad,p.roll*rad,'YXZ')).setPosition(...p.base)
}
export const grade=(slope:P)=>Math.atan(Math.hypot(slope[0],slope[2]))/rad
export const channels=[
  ['Width','span',1.2,7,' m'],['Depth','depth',1.2,7,' m'],['Wall height','height',0,5,' m'],
  ['Roof rise','rise',0,5,' m'],['Skew','skew',-0.25,0.25,'%'],['Taper','taper',-0.25,0.25,'%'],
  ['Roll','roll',-18,18,'°'],['Pitch','pitch',-18,18,'°'],['Turn','turn',-90,90,'°'],
] as const
export function showValue(n:number,unit:string){
  const scaled=unit==='%'?n*100:unit==='°'?loop(n+180,360)-180:n
  const value=scaled.toFixed(unit===' m'?2:1)
  return (Number(value)===0?value.replace('-',''):value.replace('-','−'))+unit
}
