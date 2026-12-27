import {add,at,axisX,axisZ,clip,dot,lift,mix,next,scale,type P,type UV} from './math'
import {crown,edges,wallHeight,type Frame} from './layout'
import {axisOf,crest,pitched,roofAt} from './profile'
import {topology} from './geodesic'
import type {Region} from './recipe'

// Common construction points for rendering and for the room solids.
export function runoff(path:P[],d:number) {
  const list=edges(path)
  return path.map((p,i)=>{
    const a=list[i].out,b=list[(i+path.length-1)%path.length].out
    return add(p,add(a,b),d/Math.max(0.45,1+dot(a,b)))
  })
}
export function slopes(r:Region,path:P[]){
  const k=axisOf(r),axis=k===0?axisZ:axisX,profile=crest(r)
  const one=['flat','lean','shed'].includes(r.roof)
  const outline=path.map(([x,,z]):UV=>[x,z])
  const dist=(p:UV)=>p[k===0?0:1]-profile.point
  const pieces=one?[outline]:[clip(outline,v=>-dist(v)),clip(outline,dist)]
  return {k,axis,profile,one,panels:pieces.map((uv,i)=>uv.map(([x,z]):P=>[x,roofAt(r,[x,0,z],i===0),z]))}
}
export function domeCourses(r:Region,base:P[]){
  const h=wallHeight(r),rise=r.rise,n=base.length
  const center:P=[r.ridge*r.span*0.26,h,0]
  const course=(radius:number,k:number,shift:boolean)=>base.map((p,i):P=>{
    const q=shift?mix(p,next(base,i),0.5):p
    const s=radius/(shift?Math.max(0.6,Math.cos(Math.PI/n)):1)
    return [q[0]*s+center[0]*k,h+k*rise,q[2]*s]
  })
  const belt=course(1+r.bulge,0.383,true),shoulder=course(0.744+r.bulge*0.32,0.731,false),cap=course(r.cap,0.887,true)
  return {center,belt,shoulder,cap,peak:lift(center,rise)}
}
export function domeGrid(r:Region,peak:P){
  return topology(r.shell).points.map(([x,k,z]):P=>[x*r.span*(1+r.flare)+peak[0]*k,wallHeight(r)+r.rise*k,z*r.depth*(1+r.flare)])
}
export function pavilion(r:Region,outside:P[]) {
  const hip=r.roof==='hip'&&r.plan==='rectangle',fold=r.roof==='folded'
  const center:P=[r.ridge*r.span*0.325,wallHeight(r)+r.rise,0]
  const half=hip?Math.max(0,Math.abs(r.span-r.depth)*0.5)*(1+r.flare):0
  const x=r.span>=r.depth
  const peak=(p:P)=>add(center,x?axisX:axisZ,Math.sign(p[x?0:2])*half)
  const ring=outside.map((p,i)=>{
    const high=fold&&(i%2===0)
    const k=high?-0.172:Math.min(0.32,r.eave*1.45/Math.min(r.span,r.depth))
    return lift(p,-r.rise*k)
  })
  return {fold,center,half,peak,ring}
}
export function enclosure(f:Frame) {
  // Include the full depth of the floor joists and their hand-cut taper.
  const floor=-.28
  const r=f.region,top=crown(r),base=f.path.map(p=>lift(p,floor))
  const cells:P[][]=[],facets:P[][]=[]
  // Split stepped and inverted roofs at the ridge. A single convex hull
  // would hide the strip of clerestory glass or fill a butterfly valley.
  if(pitched(r)||r.roof==='flat'){
    const panels=slopes(r,top).panels.filter(p=>p.length>=3)
    if(r.flare)cells.push([...base,...top.map(p=>at(p,Math.min(p[1],roofAt(r,p))))])
    for(const panel of panels) {
      const foot=panel.map(p=>at(scale(p,1/(1+r.flare)),floor))
      cells.push([...foot,...panel])
    }
    facets.push(...slopes(r,runoff(top,r.eave)).panels.filter(p=>p.length>=3))
  }else{
    cells.push([...base,...top])
    if(r.roof==='dome'){
      const {belt,shoulder,cap,peak}=domeCourses(r,top)
      const shell=r.shell==='crowned'?[...top,...belt,...shoulder,...cap,peak]:domeGrid(r,peak)
      cells.push(shell)
    }else if(r.roof!=='none'){
      const {ring,peak,fold}=pavilion(r,runoff(top,r.eave))
      if(fold) {
        for(let i=0;i<ring.length;i++){
          const j=(i+1)%ring.length
          cells.push([ring[i],ring[j],peak(ring[i]),at(peak(ring[i]),wallHeight(r)-.05),top[i],top[j]])
        }
      }else cells.push([...top,...ring,...ring.map(peak)])
    }
  }
  return {cells,facets}
}
