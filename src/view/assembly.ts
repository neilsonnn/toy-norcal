import type {Design,Facade,Region} from '../model/recipe'
import {facadeSettings,faces} from '../model/recipe'
import {clamp,lerp} from '../model/math'
import {wallHeight} from '../model/layout'
import {ease} from '../model/sequence'
import type {Plan} from '../model/lifetime'
import type {Batch,Stage} from '../model/joinery'

export const assemblySeconds=3.6
const fallSeconds=1.2
export const assemblyDuration=(cycle:boolean)=>assemblySeconds+(cycle?fallSeconds:0)
export function destructionTime(plan:Plan,seconds:number){
  // Leave two frames of empty ground before cutting to the next lot.
  const fall=clamp((seconds-assemblySeconds)/(fallSeconds-2/60))
  return fall<.68?lerp(plan.buildSeconds,plan.clearAt,fall/.68):
    lerp(plan.clearAt,plan.duration,(fall-.68)/.32)
}
export function assemblyOrder(ids:readonly number[]){
  const first=[25,57,40,54,55,53,5,56].map(n=>n-1).filter(id=>ids.includes(id))
  return [...new Set([...first,...ids])]
}

// A hard cut always uses the authored dimensions. For a room sequence,
// keep earlier rooms in place and let the solver recut their shared edges.
export const cutSeconds=.5
export function assemblyCuts(houses:readonly Design[],byRoom:boolean){
  return houses.flatMap((d,index)=>{
    const count=d.parts.filter(r=>!r.hidden).length
    return Array.from({length:byRoom?count:1},(_,i)=>({index,rooms:byRoom?i+1:count}))
  })
}
export function cutDesign(source:Design,rooms:number):Design{
  let visible=0
  const parts=source.parts.map(r=>r.hidden||++visible<=rooms?r:{...r,hidden:true})
  return visible<=rooms?source:{...source,parts}
}

// Independent of the display rate. Only the architectural inputs are sampled.
// Both the stock and the drawing are read from the same solver evaluation.
const delay=(index:number)=>.20*Math.min(3,index)
const complete=2.32
export type AssemblyOverlay={seconds:number;opacity:number;wallsOnly?:boolean}
export function assemblyFrame(seconds:number,cycle=true,roomCount=1){
  const t=clamp(seconds,0,assemblyDuration(cycle))
  // Start fading only when the LAST room has reached its final shape.
  // An always-built parameter study keeps its drawing on the whole time.
  const built=complete+delay(Math.max(0,roomCount-1))
  const opacity=cycle?.45*(1-ease(t,built,built+.42)):.45
  const overlay:AssemblyOverlay={seconds:t,opacity}
  // Only stock visibility uses the build clock. Both modes sample the same volumes.
  const buildTime=cycle?t:Infinity
  return {seconds:Math.min(t,complete+delay(3)),buildTime,overlay,destruction:cycle&&t>=assemblySeconds}
}

// The faster part of each move overlaps a longer, gentler one. Both
// curves are monotone, so acceleration never produces a bounce or a hold.
const peaks={floor:.29,walls:.73,roof:1.18,openings:1.64}
export type AssemblyPart=keyof typeof peaks
function move(t:number,part:AssemblyPart,start:number,end:number){
  const peak=peaks[part]
  const width=Math.min(.23,peak-start,end-peak)
  return lerp(ease(t,start,end),ease(t,peak-width,peak+width),.60)
}
export function wireAccent(t:number,part:AssemblyPart){
  const x=t-peaks[part]
  return ease(x,-.10,.035)*(1-ease(x,.035,.30))
}

function fenestration(f:Facade,t:number){
  const open=move(t,'openings',.93,1.97),slide=move(t,'openings',1.05,2.20)
  return {
    width:f.width*lerp(.38,1,open),height:f.height*lerp(.42,1,open),
    sill:f.sill+f.height*.21*(1-open),
    offset:lerp(f.offset<0?.42:-.42,f.offset,slide),swing:f.swing*slide,
  }
}

function regionAt(r:Region,root:Region,t:number,main?:Region):Region{
  if(t<0)return {...r,hidden:true}
  if(t>=complete)return r
  // Start with a buildable floor. Unfold its depth a beat after the span.
  // The last small width change happens *after* the siding, exposing how
  // the same edit re-spaces the posts, boarding and window reveals.
  const span=.47+.38*move(t,'floor',-.05,.88)+.15*move(t,'openings',1.33,2.14)
  const depth=.56+.44*move(t,'floor',.12,1.18)
  const lift=move(t,'floor',0,.64),wall=move(t,'walls',.19,1.49)
  const roof=move(t,'roof',.66,2.23),join=move(t,'walls',.32,1.64)
  const dx=r.x-root.x,dz=r.z-root.z
  const radius=Math.hypot(dx,dz)
  // A rooftop lantern follows the changing plate and ridge of the room
  // beneath it. Preserve its measured seat when the pitch reaches its target.
  const stacked=main&&!r.parent&&r.foot==='none'&&r.y>1.4
  const seat=stacked?main.y+wallHeight(main)+
    (r.y-root.y-wallHeight(root))*(root.rise?main.rise/root.rise:1):undefined
  const side=r!==root&&!stacked&&radius>.2&&!r.parent
  const reach=side?.64*(1-join)/radius:0

  const other:Region['other']={}
  for(const face of faces)if(r.other[face]){
    other[face]={...r.other[face],...fenestration(facadeSettings(r,face),t)}
  }
  return {...r,...fenestration(r,t),other,
    span:r.span*span,depth:r.depth*depth,
    x:r.x+dx*reach,z:r.z+dz*reach,
    y:seat??lerp(Math.min(r.y,.22),r.y,lift),
    wall:lerp(Math.min(.35,r.wall*.58),r.wall,wall),
    flare:r.flare*wall,skew:r.skew*depth,taper:r.taper*span,
    rise:r.rise*lerp(.16,1,roof),ridge:r.ridge*roof,fall:r.fall*roof,
    eave:r.eave*lerp(.28,1,roof),projection:r.projection*lerp(.58,1,join),
    jamb:r.jamb*move(t,'roof',.55,1.66),
  }
}

export function assemblyDesign(source:Design,seconds:number):Design{
  const root=source.parts.find(r=>!r.hidden)!
  const main=regionAt(root,root,seconds)
  let index=1
  const parts=source.parts.map(r=>r.hidden?r:r===root?main:regionAt(r,root,seconds-delay(index++),main))
  return parts.every((r,i)=>r===source.parts[i])?source:{...source,parts}
}

export const stageTime:Record<Stage,number>={
  Footings:0,Floors:.09,Structure:.26,Cladding:.96,Windows:1.02,Roof:1.43,Details:1.87,
}
export function localTime(seconds:number,index:number){return seconds-delay(index)}

// A new cut can produce a different board count. Select whole pieces on
// the current batch rather than reusing vertex indices from the last pose.
export function assemblyIndex(batch:Batch,times:Map<string,number>,indices:Uint32Array,finish?:Float32Array){
  let count=0,piece=0
  for(const {stage,id,start,count:size} of batch.ranges){
    const t=times.get(id)!
    for(let pos=start;pos<start+size;piece++){
      const end=batch.ends[piece]
      const at=batch.piles.has(piece)?0:batch.rafters.has(piece)?.68:
        batch.decking.has(piece)||batch.joists.has(piece)?.12:stageTime[stage]
      if(t>=at&&!batch.roofTarps.has(piece)&&!batch.tarps.has(piece)){
        for(let v=pos;v<end;v++)indices[count++]=v
        if(finish&&batch.embers.has(piece))finish.fill(5,pos,end)
      }
      pos=end
    }
  }
  return count
}
