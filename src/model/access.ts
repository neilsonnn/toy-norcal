import type {Flight} from './joinery'
import { add, clamp, dot, lift, sub, type P } from './math'
import { edges, type Edge, type Frame, type Layout } from './layout'
import { entrance } from './openings'
import type { Region } from './recipe'

/** Solve the stair run on the inclined ground once in the same coordinates
 * used by the outdoor scatter. The top may be on a tilted porch. */
export function stairRun(layout:Layout,frame:Frame,top:P,e:Edge,kind:Region['access']){
  const [x,y,z]=frame.toWorld(top)
  const h=y-layout.ground(x,z)
  if(kind==='none'||h<0.104)return 0
  const [dx,,dz]=sub(frame.toWorld(add(top,e.out)),[x,y,z])
  const slope=dot([dx,0,dz],layout.gradient)
  const run=kind==='ladder'?0.21:kind==='ramp'?2.35:1.29
  return clamp(h*run/Math.max(0.24,1+slope*run),0.18,Math.min(8.6,h*run*1.91))
}

/** World-space walk from each door across the porch and down the steps. */
export function walks(layout:Layout) {
  return layout.active.flatMap(frame=>{
    const r=frame.region
    const d=frame.entry??entrance(r,edges(frame.path))
    if(!d.active&&r.deck==='none'&&r.cladding!=='frame')return []
    const e=d.edge
    const start=lift(add(e.a,e.dir,d.active?d.center:e.len/2),r.deck==='balcony'?Math.max(0.73,r.wall-0.038):-0.037)
    const landing=add(start,e.out,r.deck==='none'?0:r.projection)
    const run=stairRun(layout,frame,landing,e,r.access)
    const [x,,z]=frame.toWorld(start)
    const [a,,b]=frame.toWorld(add(landing,e.out,run+0.48))
    const u=a-x,v=b-z,len=Math.max(0.0001,u*u+v*v)
    return [{x,z,u,v,len}]
  })
}
export function clearWalks(paths:ReturnType<typeof walks>,x:number,z:number,radius:number) {
  for(const p of paths){
    const k=clamp(((x-p.x)*p.u+(z-p.z)*p.v)/p.len)
    let dx=x-(p.x+p.u*k),dz=z-(p.z+p.v*k)
    let d=Math.hypot(dx,dz)
    if(d>=radius)continue
    if(d<0.001){dx=p.v;dz=-p.u;d=Math.sqrt(p.len)}
    x+=dx*(radius/d-1)
    z+=dz*(radius/d-1)
  }
  return {x,z}
}

// Project the same pitch for the planted roots and the instanced staircase.
export function stepPitch(kind:Flight['kind'],style:Flight['style']){
  const run=kind==='ladder'?.062:kind==='ramp'?.255:style==='dogleg'?.31:style==='suspended'?.216:.258
  const drop=kind==='ladder'?.289:kind==='ramp'?.114:style==='wide'?.173:.198
  return {run,drop}
}
