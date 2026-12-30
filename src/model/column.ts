import {canopy} from './clearing'
import {buildAt,type Plan} from './lifetime'
import {clamp,lerp,random,tau} from './math'
import type {Placement} from '../autoroad/layout'

// Ground coordinates and tree heights in metres, in the shared site's frame.
// Only the cabin changes. Leave an open approach between the two flanks.
type Stem=[x:number,z:number,height:number,pine?:boolean]
const rows:Stem[][]=[
  [[-4.3,1.25,5.3],[-1.25,5.6,4.2,true],[-2.75,-3.05,4.25],[.42,-4.7,4.45,true],[4.3,-1.5,5.15],[2.75,-1.8,3.7,true]],
  [[-5.6,2.1,5.9,true],[-3.5,1.25,4.9],[-2.3,-3.4,4.05,true],[.3,-3.55,4.7],[5,-2.5,5.95],[4.1,-.38,3.5,true]],
  [[-4.5,3.3,5.0],[-4.8,.18,5.25,true],[-2.8,1.65,3.8,true],[1.7,-4.4,4.75],[5.85,-1.8,4.2],[3.25,-1.3,5.55,true]],
]
export type ColumnVariant='overlay'|'sparse'|'clean'
const sparseRows:Stem[][]=[
  [[-5.4,1.94,5.85,true],[-1.28,4.9,3.55,true],[4.6,-1.75,5.15]],
  [[-4.23,1.15,4.85],[.36,-4.65,4.35,true],[4.81,-3.74,5.95,true],[3.14,-1.4,3.53,true]],
  [[-4.48,3.12,4.9],[-3.35,.42,5.22,true],[4.45,-1.82,6.12,true]],
]

export function columnGrove(row:number,seed:number,variant:ColumnVariant='overlay'):Placement[]{
  const layout=variant==='overlay'?rows:sparseRows
  const turn=random(seed,'column grove')
  return layout[row%layout.length].map(([x,z,height,pine])=>({x,z,yaw:turn()*tau,...canopy(!!pine,height)}))
}

// Keep the opening second of the original two-second cut intact.
// Play the remaining weathering, fall and clearing in half the time.
const cleanLead=1,cleanFall=.5,collapsedHold=2/60
export const columnSeconds={overlay:1,sparse:1,clean:cleanLead+cleanFall+collapsedHold}
export const cleanCabins=24
export const overlaySeconds=.2
export function columnFrame(plan:Plan,seconds:number,variant:ColumnVariant='overlay'){
  // Only the sparse cut waits for the plan to clear. The other cuts start on footings.
  const start=variant==='sparse'?overlaySeconds:0
  const root=plan.rooms[0]
  const footing=lerp(root.start,root.end,buildAt.Footings+.001)
  if(variant==='clean'){
    // At half clearance the walls have landed and the roof is still in the pile.
    // Pause only the building clock for one extra construction beat.
    const rubble=plan.clearAt+plan.clearSeconds*.5
    const middle=lerp(footing,plan.duration,.5)
    const impact=cleanLead+cleanFall*(rubble-middle)/(plan.duration-middle)
    seconds-=clamp(seconds-impact,0,collapsedHold)
  }
  const progress=variant==='clean'
    ? .5*(Math.min(seconds/cleanLead,1)+Math.max(0,seconds-cleanLead)/cleanFall)
    : (seconds-start)/(columnSeconds[variant]-start)
  return {
    time:seconds<start?0:lerp(footing,plan.duration,clamp(progress)),
    overlay:variant!=='clean'&&seconds<overlaySeconds,
  }
}
