import { footprint, wallHeight, type Edge } from './layout'
import type { Region } from './recipe'
import { bounds, clamp, mix, type P } from './math'

export const pitched = (r:Region) => ['gable','cross','saltbox','monitor','butterfly','shed','lean'].includes(r.roof)
export const axisOf = (r:Region) => r.roof==='cross'||r.roof==='lean'?2:0
export function crest(r:Region) {
  const axis=axisOf(r)
  const box=bounds(footprint(r)), factor=1+r.flare
  const half=box.size[axis]*factor*0.5
  const center=box.center[axis]*factor
  const t=r.roof==='saltbox'?clamp(r.ridge-0.34,-0.78,0.78):r.ridge
  return {half,point:center+half*t,center}
}
// The exact same piecewise linear profile trims siding, jambs and roof cuts.
export function riseAt(r:Region,p:P,upper=false) {
  const {half,center,point:ridge}=crest(r)
  const point=ridge-center
  const q=p[axisOf(r)]-center
  let k=0
  if(r.roof==='shed'||r.roof==='lean') k=0.5-q/(half*2)
  if(['gable','cross','saltbox','butterfly','monitor'].includes(r.roof)){
    k=q<point?(q+half)/(point+half):(half-q)/(half-point)
    if(r.roof==='butterfly') k=1-k
    if(r.roof==='monitor') k=k*0.56+(upper?0.44:0)
  }
  const along=axisOf(r)===2?p[0]/r.span:p[2]/r.depth
  return r.rise*Math.max(k,-0.28)+(pitched(r)||r.roof==='flat'?along*r.fall:0)
}
export function roofAt(r:Region,p:P,upper?:boolean) {
  return wallHeight(r)+riseAt(r,p,upper??p[axisOf(r)]<crest(r).point)
}
export function divisions(r:Region,e:Edge) {
  const axis=axisOf(r),ridge=crest(r).point/(1+r.flare),v=e.b[axis]-e.a[axis]
  const t=(ridge-e.a[axis])/v
  return pitched(r) && r.roof!=='shed' && r.roof!=='lean' && t>0.0001 && t<0.9999?[0,t*e.len,e.len]:[0,e.len]
}
export function wallTop(r:Region,e:Edge,s:number,upper?:boolean){
  const p=mix(e.a,e.b,s/e.len)
  return roofAt(r,[p[0]*(1+r.flare),0,p[2]*(1+r.flare)],upper)
}
