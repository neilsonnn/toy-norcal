import {clamp,lerp} from './math'
import {bearing,ease} from './sequence'
import {fallAges,lifePlan,stateAt,timing,type Piece} from './lifetime'
import type {Layout} from './layout'
import type {Design,Region} from './recipe'

// The catalogue uses one-based design numbers. Keep the batch order explicit:
// equal counts alone don't tell us whether two rooms have the same role.
export const batches=[
  {name:'Folded octagons',ids:[4,35]},
  {name:'Paired sheds',ids:[21,27,44]},
  {name:'Dome and wing',ids:[3,47]},
  {name:'Lean-tos',ids:[6,37,20,43,17]},
  {name:'Gables',ids:[7,8,45]},
  {name:'Pyramids',ids:[18,46,58]},
  {name:'Gable and wing',ids:[14,52]},
]
export const morphSeconds=1.5

// The sliders span the full design run and the full lifetime independently.
// Playback builds once, reopens the frame between designs, then tears down.
export const batchTiming={build:1.5,age:4,clear:.5,loop:4.75}
export const batchSeconds=batchTiming.build+batchTiming.age+batchTiming.clear
const finished=batchTiming.build/batchSeconds
export const batchCollapse=(batchTiming.build+batchTiming.age)/batchSeconds

// Clear the wreck in the same order the bays gave way. Pieces from one
// fall leave together, with the foundation stones and sill ring last.
const cleanupLoads=5
export function batchClearAt(piece:Piece){
  if(piece.stage==='Footings'||piece.footprint)return 1
  return clamp(piece.fallAt-2,1,cleanupLoads)/cleanupLoads
}

type Track='age'|'loop'
const duration=(track:Track)=>track==='loop'?batchTiming.loop:batchSeconds
export const batchProgress=(time:number,track:Track='age')=>clamp(time/duration(track))
export const batchTime=(progress:number,track:Track='age')=>clamp(progress)*duration(track)
export const batchInk=(progress:number)=>ease(progress,0,.055)*(1-ease(progress,batchCollapse-.13,batchCollapse-.02))

export const zenith={start:.62,end:batchTiming.loop+.14}
export const slideTime=(seconds:number)=>batchTime((seconds-zenith.start)/(batchTiming.loop-zenith.start),'loop')
const cleanupAt=batchSeconds-batchTiming.clear
export function playbackAge(seconds:number,shape=0,legs=1){
  if(seconds<zenith.start)return finished*clamp(seconds/zenith.start)
  if(seconds<=zenith.end){
    // Each integer is a complete house. Halfway along a slide, peel back
    // to the rafters and studs without ever losing the floor or the walls' frame.
    const phase=shape*legs
    const open=ease(Math.abs(phase-Math.round(phase)),.09,.48)
    return finished*lerp(1,.61,open)
  }
  if(seconds<cleanupAt)return lerp(finished,batchCollapse,(seconds-zenith.end)/(cleanupAt-zenith.end))
  return batchProgress(seconds)
}

// Scrubbing still visits every damage state, with no dead zone in the slider.
export function playbackTime(age:number,current=0){
  if(age<finished)return zenith.start*clamp(age/finished)
  if(age===finished)return clamp(current,zenith.start,zenith.end)
  if(age<batchCollapse)return lerp(zenith.end,cleanupAt,(age-finished)/(batchCollapse-finished))
  return batchTime(age)
}

// Each pair of adjacent designs gets a complete ease, including the
// intermediate houses in a long run. No held frames between legs.
export const throughTurn=(t:number)=>ease(t)

// The build and teardown have fixed lengths. Only the middle section
// expands as more designs are added to a run.
export const runDuration=(legs:number)=>zenith.start+legs*morphSeconds+batchSeconds-batchTiming.loop

export class BatchPlayback {
  shape=0
  age=0
  structurePlaying=true
  agePlaying=true
  private time:number|undefined=0

  get paused(){return !this.structurePlaying&&!this.agePlaying}

  start(legs:number,offset=0){
    this.shape=0
    if(this.agePlaying)this.age=0
    this.time=this.agePlaying?0:undefined
    this.advance(offset,legs)
  }

  scrub(track:'structure'|'age',value:number){
    if(track==='structure'){this.structurePlaying=false;this.shape=clamp(value)}
    else {this.agePlaying=false;this.age=clamp(value)}
    this.time=undefined
  }

  // Return the excess seconds at a cut, even if the next run is longer.
  advance(dt:number,legs:number):number|undefined{
    if(dt<=0||this.paused)return
    const length=legs*morphSeconds
    if(!this.structurePlaying){
      // Repeat the full lifetime on exactly the selected geometry.
      this.time=undefined
      this.age=(this.age+dt/batchSeconds)%1
      return
    }
    if(!this.agePlaying){
      this.time=undefined
      const remaining=(1-this.shape)*length
      if(dt+1e-9>=remaining)return Math.max(0,dt-remaining)
      this.shape+=dt/length
      return
    }
    const end=zenith.start+length
    if(this.time===undefined){
      // Rejoin from the selected pose. Keep a damaged house in place
      // through cleanup. A partial build catches up to the moving frame.
      if(this.age>finished)this.time=end+playbackTime(this.age)-batchTiming.loop
      else {
        const target=playbackAge(zenith.start,this.shape,legs)
        const catchup=Math.abs(target-this.age)*zenith.start/finished
        if(dt<catchup){this.age=lerp(this.age,target,dt/catchup);return}
        dt-=catchup
        this.time=zenith.start+this.shape*length
      }
    }
    const before=this.time
    this.time+=dt
    const duration=runDuration(legs)
    if(this.time+1e-9>=duration)return Math.max(0,this.time-duration)
    if(before<=end)this.shape=clamp((this.time-zenith.start)/length)
    const ageTime=this.time<end?Math.min(this.time,zenith.start):batchTiming.loop+this.time-end
    this.age=playbackAge(ageTime,this.shape,legs)
  }
}

// A manual skip takes the short route to an empty site. Unwind an
// unfinished build or run the remaining life forward, easing into cleanup.
export function leaveBatch(time:number,seconds:number){
  if(time<zenith.start)return Math.max(0,time-3*seconds)
  return Math.min(batchSeconds,Math.max(time,zenith.end)+seconds*2.5)
}

export function batchAt(index:number,elapsed:number,count:number){
  // Carry fractional frames into the next design, even across the last cut.
  const advance=Math.floor((elapsed+1e-9)/batchSeconds)
  return {index:(index+advance)%count,time:Math.max(0,elapsed-advance*batchSeconds)}
}

// Bind each instant of the film to the current cut of the house. The weak
// corner, loads and fall direction depend on the changing footprint.
export function batchLife(d:Design,layout:Layout,age:number){
  const plan=lifePlan(d,timing.buildSeconds,0,'all',true,layout)
  const start=plan.rooms[0].start
  const wear=clamp((age-finished)/(batchCollapse-finished))
  const firstFall=.58,lastWall=.95
  const wallSteps=fallAges.length-2
  const failure=wear<lastWall?wallSteps*clamp((wear-firstFall)/(lastWall-firstFall)):
    wallSteps+2*clamp((wear-lastWall)/(1-lastWall))
  const i=Math.floor(failure)
  const timeAt=(j:number)=>lerp(plan.buildSeconds,plan.clearAt,fallAges[j]??1)
  const time=age<finished?lerp(start,plan.buildSeconds,age/finished):
    wear<firstFall?lerp(plan.buildSeconds,timeAt(0),wear/firstFall):
    lerp(timeAt(i),timeAt(i+1),failure-i)
  const frame=stateAt(plan,time)
  const clearing=clamp((age-batchCollapse)/(1-batchCollapse))
  frame.removal=Math.round(clearing*cleanupLoads)/cleanupLoads
  // Between a bay's roof falling and its wall hitting the ground, let the
  // still-connected siding and studs tip together about the sill.
  for(const room of frame.rooms){
    if(room.step>=3&&room.step<7&&failure>=room.step-.5)room.step+=.5
  }
  return {plan,frame}
}

// Each segment has a constant kit of parts: seed, roof construction, window
// type, cladding, door and fixtures. Interpolate the measurements instead of
// switching kits or blending unrelated triangles at the midpoint.
const dimensions=['x','y','z','span','depth','wall','skew','taper','fall','flare','bulge','cap',
  'rise','ridge','eave','jamb','projection','width','height','sill','offset','swing'] as const

function sameVolume(a:Region,b:Region){
  return a.plan===b.plan&&a.roof===b.roof&&a.floors===b.floors&&
    (a.plan!=='polygon'||a.sides===b.sides)&&(a.roof!=='dome'||a.shell===b.shell)
}
export function morphBatch(members:Design[]){
  const kit=members[0]
  if(members.length<2||members.some(d=>d.parts.length!==kit.parts.length||
    d.parts.some((r,j)=>!sameVolume(r,kit.parts[j])||r.hidden!==kit.parts[j].hidden))){
    throw Error('Each room needs a matching footprint, roof and number of storeys')
  }
  const seconds=(members.length-1)*morphSeconds
  const sample=(time:number,continuous=false):Design=>{
    const phase=clamp(time/seconds)*(members.length-1)
    const i=Math.min(Math.floor(phase),members.length-2)
    const a=members[i],b=members[i+1],t=continuous?throughTurn(phase-i):ease(phase-i)
    const parts=kit.parts.map((original,j)=>{
      const from=a.parts[j],to=b.parts[j],r={...original}
      for(const key of dimensions)r[key]=lerp(from[key],to[key],t)
      for(const key of ['turn','pitch','roll'] as const)r[key]=bearing(from[key],to[key],t)
      return r
    })
    return {...kit,parts}
  }
  return {sample,seconds,stops:members.map((_,i)=>sample(i*seconds/(members.length-1)))}
}

export const boomStages=['walls','roof','door','windows'] as const
export type BoomStage=typeof boomStages[number]
export const boomBeat=.25
export const boomSeconds=boomBeat*boomStages.length
export const boomStage=(time:number)=>boomStages[clamp(Math.floor(time/boomBeat),0,boomStages.length-1)]
// These five have no separate door or window cutter in the restored model.
export const hasFourStages=(id:number)=>![32,33,46,53,58].includes(id+1)

export function boomDesign(d:Design,stage:BoomStage):Design{
  if(stage==='windows')return d
  return {...d,parts:d.parts.map((r):Region=>{
    const other:Region['other']={}
    for(const key of Object.keys(r.other) as (keyof Region['other'])[]){
      other[key]={...r.other[key],window:'none'}
    }
    // Regenerate uncut boards. Hiding only the glass would leave a hole.
    return {...r,other,window:'none',skylights:0,stove:false,fitting:'none',
      door:stage==='door'?r.door:'none',deck:stage==='door'?r.deck:'none',
      access:stage==='door'?r.access:'none'}
  })}
}
