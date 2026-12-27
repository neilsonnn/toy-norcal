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

/** Pure, deterministic evaluation. No DOM, renderer, date or global RNG.
 * Socket resolution must precede stock cutting so footing lengths are known. */
export function generate(recipe:Design,timelapse=false) {
  const layout=resolve(recipe)
  const out=output()
  const space=new Spatial(layout)
  for(const f of layout.active)f.entry=fitEntry(f,space)
  const joints=connections(layout,space)
  const rooms=layout.active.map(frame=>{
    const c=new Carpenter(out,layout,frame,recipe.seed,space,timelapse)
    c.passages=joints.get(frame.region.id)??[]
    const door=frame.entry!
    space.traffic(frame,door,c.passages)
    return {c,door}
  })
  planWindows(rooms)
  for(const {c,door} of rooms){
    floors(c)
    raiseWalls(c,door)
    raiseRoof(c)
    porch(c,door)
  }
  const seams=joinRoofs(rooms)
  for(const {c,door} of rooms)finish(c,door)
  if(timelapse)installRoofCanvas(out)
  out.solid.finish()
  out.panes.finish()
  return {layout,space,seams,...out,triangles:(out.solid.count+out.panes.count)/3}
}
export type Building=ReturnType<typeof generate>
