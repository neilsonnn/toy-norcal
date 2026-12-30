import type { BoomStage } from './houseStudies'
import { furnish } from './interior'
import { studyFor } from './heroes'
import { type Design } from './recipe'
import { resolve } from './layout'
import { output, Carpenter } from './joinery'
import { connections } from './passages'
import { fitEntry, planWindows } from './openings'
import { floors, porch } from './foundation'
import { raiseWalls } from './walls'
import {installRoofCanvas} from './roofCanvas'
import { raiseRoof } from './roof'
import { joinRoofs } from './roofSeams'
import { Spatial } from './spatial'
import { finish } from './details'
import { clamp,mix,type P } from './math'
import { roofAt } from './profile'

/** Pure, deterministic evaluation. No DOM, renderer, date or global RNG.
 * Socket resolution must precede stock cutting so footing lengths are known. */
export function generate(recipe:Design,timelapse:boolean|'moving'=false,adaptive=false,stage?:BoomStage) {
  const finished=!stage||stage==='windows',roofed=stage!=='walls'
  const hero=studyFor(recipe)
  const moving=timelapse==='moving'
  const layout=resolve(recipe)
  // Keep one stack on the persistent room throughout a morph. A wing can
  // grow larger than the core or slide away, taking its stove with it.
  if(moving)for(const [i,f] of layout.active.entries()){
    const stove=i===0
    if(f.region.stove!==stove)f.region={...f.region,stove}
  }
  const out=output()
  out.solid.adaptive=adaptive
  if(moving){
    out.solid.repairSites=[]
    out.solid.roofKeys=new Map()
  }
  const space=new Spatial(layout)
  for(const f of layout.active)f.entry=fitEntry(f,space)
  const joints=connections(layout,space)
  const rooms=layout.active.map(frame=>{
    const c=new Carpenter(out,layout,frame,recipe.seed,space,!!timelapse)
    c.roofGlass=finished
    c.passages=joints.get(frame.region.id)??[]
    const door=frame.entry!
    space.traffic(frame,door,c.passages)
    return {c,door}
  })
  planWindows(rooms)
  for(const {c,door} of rooms){
    floors(c)
    raiseWalls(c,door)
    if(roofed&&!hero?.roof?.(c))raiseRoof(c,moving)
    if(finished||stage==='door')porch(c,door)
  }
  const seams=roofed?joinRoofs(rooms):[]
  if(finished)for(const {c,door} of rooms){
    finish(c,door)
    if(!hero)continue
    // Stow projecting steps, rails and the weaver's roof extension
    // against the moving wall before switching to ordinary carpentry.
    const r=c.r,reach=r.detailReach??1
    if(reach<1)c.detailPose=(p:P)=>{
      const x=clamp(p[0],-r.span/2,r.span/2),z=clamp(p[2],-r.depth/2,r.depth/2)
      const h=clamp(p[1],0,roofAt(r,[x,0,z]))
      return mix([x,h,z],p,reach)
    }
    hero.finish(c)
    c.detailPose=undefined
  }
  const interior=timelapse&&finished?furnish(rooms.map(r=>r.c),moving):undefined
  if(timelapse&&finished)installRoofCanvas(out)
  out.solid.finish()
  out.panes.finish()
  return {layout,space,seams,interior,...out,triangles:(out.solid.count+out.panes.count)/3}
}
export type Building=ReturnType<typeof generate>
