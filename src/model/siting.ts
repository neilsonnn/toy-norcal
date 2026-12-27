import { add, dot, sub, type P } from './math'
import { edges, resolve, type Frame } from './layout'
import { entrance } from './openings'
import { faces, type Design, type Face, type Region } from './recipe'

/** A signed clearance along the best separating axis in plan. Negative values
 * are penetrations, including the little intentional lap at an attachment. */
export function clearance(a:P[],b:P[]) {
  let best=-Infinity
  for(const poly of [a,b]) {
    for(let i=0;i<poly.length;i++){
      const [x,,z]=sub(poly[(i+1)%poly.length],poly[i])
      const length=Math.hypot(x,z)
      if(length<1e-6)continue
      const axis:P=[z/length,0,-x/length]
      let l=Infinity,h=-Infinity,L=Infinity,H=-Infinity
      for(const v of a){const u=dot(v,axis);l=Math.min(u,l);h=Math.max(u,h)}
      for(const v of b){const u=dot(v,axis);L=Math.min(u,L);H=Math.max(u,H)}
      best=Math.max(best,l-H,L-h)
    }
  }
  return best
}
function reserve(f:Frame) {
  const r=f.region
  const door=entrance(r,edges(f.path))
  if(!door.active||r.dock==='above')return
  const {edge,center}=door
  const depth=(r.deck==='none'?0.35:r.projection)+(r.access==='steps'||r.access==='ramp'?2.3:0.82)
  const p=add(edge.a,edge.dir,center)
  return [[-1,0],[1,0],[1,depth],[-1,depth]].map(([u,z])=>f.toWorld(add(add(p,edge.dir,u),edge.out,z)))
}
const reverse:Record<Face,Face>={front:'back',back:'front',left:'right',right:'left'}
export function sockets(parts:Region[]) {
  return parts.flatMap(parent=>{
    if(parent.dock==='above')return []
    return faces.flatMap(dock=>{
      if(parent.door!=='none' && parent.entry===dock)return []
      if(parent.dock===reverse[dock])return []
      if(parts.some(p=>p.parent===parent.id&&p.dock===dock))return []
      return [{parent,dock}]
    })
  })
}
type Candidate = {part:Region,priority:number}
/** Generate several possible local bearings, test the actual transformed
 * footprints and reserve the path to each exterior door. Hand-authored
 * layouts skip this pass so overlapping parts are still an artistic choice. */
export function siteWing(d:Design,candidates:Candidate[]) {
  const frames=resolve(d).active.filter(f=>f.region.dock!=='above')
  const landings=frames.map(reserve).filter((p):p is P[]=>!!p)
  const center=frames[0].toWorld([0,0,0])
  let best=Infinity,chosen=candidates[0].part
  for(const {part,priority} of candidates){
    const addition=resolve({...d,parts:[...d.parts,part]})
    const trial=addition.frames.get(part.id)!
    const approach=reserve(trial)
    // Prefer a downhill site to lifting the entire original floor uphill.
    const original=frames.find(f=>f.region.id===part.parent)!
    const lift=addition.frames.get(part.parent!)!.matrix.elements[13]-original.matrix.elements[13]
    let score=priority+Math.max(0,lift-0.08)*1.27
    const [x,,z]=sub(trial.toWorld([0,0,0]),center)
    score+=0.027*Math.hypot(x,z)
    for(const f of frames) {
      const gap=clearance(f.base,trial.base)
      if(f.region.id===part.parent) {
        // A notch at an oblique corner makes a better joint than point contact.
        score+=0.84*Math.abs(gap+0.33)+Math.max(0,gap+0.07)*56
      }else {
        score+=Math.max(0,-gap)*80+Math.max(0,0.32-gap)*1.9
      }
      if(approach)score+=Math.max(0,0.13-clearance(f.base,approach))*28
    }
    for(const p of landings)score+=Math.max(0,0.22-clearance(p,trial.base))*38
    if(score<best){best=score;chosen=part}
  }
  return chosen
}
