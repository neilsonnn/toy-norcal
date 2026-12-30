import {Ray,Vector3} from 'three'
import type {Design} from './recipe'
import {resolve} from './layout'
import {cornerLoads,fallBand,fallDirection,settlementAt} from './settlement'
import {clamp,hash,random,type P} from './math'
import type {Building} from './generate'
import type {Batch,Stage} from './joinery'

// Time is in seconds and settlement in metres. Random terms are symmetric,
// independently seeded per room, so a replay or backward scrub is identical.
export const timing={
  buildSeconds:.8,
  livedSeconds:.75,
  decaySeconds:1.3,decayVariation:.1,
  maintenance:.86,
  sink:.405,sinkVariation:.055,
  sag:.074,sagVariation:.019,
  clearSeconds:.4,
}

const roundRoom=(p:Design['parts'][number])=>p.plan==='round'||p.plan==='octagon'||
  p.roof==='dome'||(p.plan==='polygon'&&p.sides>=7)
export function restored(d:Design):Design{
  const main=d.parts.find(p=>!p.hidden)
  return {...d,parts:d.parts.map(p=>{
    const fresh={...p,loss:0,gaps:0,sag:0,wear:Math.min(.1,p.wear)}
    if(d.family!=='Ruins')return fresh
    // Keep the original pose, even for badly tilted rooms. Replace missing
    // fabric for the timelapse only. The original drawing stays editable.
    if(p===main){
      if(p.roof==='none')fresh.roof='shed'
      if(p.cover==='rafters')fresh.cover='boards'
      if(p.cladding==='frame'||p.cladding==='open'){
        fresh.cladding='salvaged'
        fresh.window='salvage'
        fresh.door='plank'
      }
    }
    if(p.door==='opening')fresh.door='plank'
    if(fresh.door!=='none'&&p.access==='none')fresh.access=p.y>1.4?'ladder':'steps'
    return fresh
  })}
}
// Step one tilts the first corner. On the following beats its footing,
// roof, wall and deck fail, followed by the three neighbouring bays.
const fallBeats=[.61,.69,.75,.795,.838,.88,.92,.96]
const slipBeats=[.75,.86,.96]
export const clearanceSteps=8
// The phase sheet holds through weathering, then gives way one bay
// at a time. Keep the far half standing even at maximum decay.
const partialBeats=[.76,.79,.82,.85,.90,.93,.96,.99]
export type CollapseMode='mixed'|'off'|'original'|'all'|'partial'
export function lifePlan(d:Design,buildSeconds=timing.buildSeconds,clearSeconds=0,mode:CollapseMode='off',together=false,layout=resolve(d)){
  clearSeconds=clamp(clearSeconds,0,2)
  buildSeconds=clamp(buildSeconds,.5,2)
  const livedEnd=buildSeconds+timing.livedSeconds
  const clearAt=livedEnd+timing.decaySeconds
  const parts=d.parts.filter(p=>!p.hidden)
  const ruin=d.family==='Ruins'&&parts.some(p=>p.loss>=.12||p.gaps>=.1)
  // Recover the earlier, seed-selected endings without changing saved designs.
  const fate=random(d.seed,'fate')()
  const collapse=mode==='all'||((mode==='original'||mode==='mixed')&&!ruin&&fate>.91)
  // Most occupied lots only lose a corner or a short run of neighbouring
  // posts. A minority survive as leaning frames with all supports intact.
  const partial=mode==='mixed'&&!collapse&&fate>.1
  // Stagger both ends independently. Later rooms start while earlier ones
  // are still open frames. Taller stacks wait a little longer for support.
  const launch=random(d.seed,'construction')
  const delays=parts.slice(1).map(p=>(p.foot==='none'&&p.y>1 ? .32 : .15)+launch()*.075)
  const offsets=delays.map(v=>v*(.68+launch()*.42))
  const spread=(values:number[],limit:number)=>{
    const sum=values.reduce((a,b)=>a+b,0)
    return sum>limit?limit/sum:1
  }
  const startScale=spread(delays,.50),endScale=spread(offsets,.46)
  let start=.045,end=1-offsets.reduce((a,b)=>a+b,0)*endScale
  const rooms=parts.map((p,i)=>{
    if(i&&!together){start+=delays[i-1]*startScale;end+=offsets[i-1]*endScale}
    const noise=random(d.seed,'age/'+p.id)
    const tail=timing.decayVariation*(2*noise()-1)
    const sinkLimit=timing.sink+timing.sinkVariation*(2*noise()-1)
    const frame=layout.frames.get(p.id)!
    const rooftop=p.dock==='above'||p.foot==='none'&&p.y>1.4
    const loads=cornerLoads(frame,d.seed,sinkLimit,layout.ground)
    const direction=fallDirection(frame,loads)
    const extent=mode==='partial'?(i===0?2:1):collapse?4:partial&&(i===0||random(d.seed,'wing/'+p.id)()<.23)?
      (random(d.seed,'edge/'+p.id)()<.24?2:1):0
    const fall=extent?{...direction,extent,
      bands:frame.base.map(([x,,z])=>fallBand(direction,x,z)),
    }:undefined
    const finish=together||i===parts.length-1?buildSeconds:end*buildSeconds
    const speed=1/(clearAt-finish+(together?0:tail))
    const scar=noise()*Math.PI*2,exposed=noise()*.1-.05
    // Use the authored roof sag as extra headroom, without starting bent.
    const sagLimit=timing.sag+timing.sagVariation*(noise()*2-1)+Math.min(.075,p.sag*.25)
    return {id:p.id,name:p.name,round:roundRoom(p),roofed:p.roof!=='none'||(ruin&&i===0),
      start:start*buildSeconds,end:finish,speed,sinkLimit,loads,direction,rooftop,fall,scar,exposed,sagLimit}
  })
  // Keep the seeded offsets between rooms, anchoring the last one to
  // the same clearing time in every film, without a hold at the end.
  const latest=Math.max(...rooms.map(r=>r.end+1/r.speed))
  for(const r of rooms)r.speed=1/(1/r.speed+clearAt-latest)
  const slips=slipBeats.map(t=>rooms.map(r=>
    weather((buildSeconds+timing.livedSeconds*t-r.end)*r.speed)))
  return {rooms,slips,buildSeconds,livedEnd,clearAt,clearSeconds,collapse,beats:mode==='partial'?partialBeats:fallBeats,duration:clearAt+clearSeconds,seed:d.seed}
}
export type Plan=ReturnType<typeof lifePlan>

// Catch the first wall buckle after the roof lands, before the
// remaining uprights tip over and the spent supports are cleared.
export function housePhases(plan:Plan){
  const {buildSeconds,livedEnd,clearAt}=plan
  const start=plan.rooms[0].start
  const construction=(fraction:number)=>start+(buildSeconds-start)*fraction
  return [
    construction((buildAt.posts+buildAt.Structure)/2),
    construction((buildAt.Windows+buildAt.Cladding)/2),
    buildSeconds+(livedEnd-buildSeconds)*.55,
    livedEnd+(clearAt-livedEnd)*.82,
    livedEnd+(clearAt-livedEnd)*.92,
    clearAt+plan.clearSeconds*.35,
  ]
}
// A single curve for repairs, wet timber and structural losses. Its slope
// increases throughout the life of the house, including the maintained years.
export function weather(age:number){
  // Age advances linearly. Most damage happens late in the occupied years.
  return .42*age+.58*age**4
}
export function stateAt(plan:Plan,time:number){
  const ruined=time>=plan.clearAt
  const clearing=plan.clearSeconds?clamp((time-plan.clearAt)/plan.clearSeconds):0
  const removal=Math.floor(clearanceSteps*clearing+1e-8)/clearanceSteps
  // Roof, walls, then piers. Keep loading the weak side between removals
  // until the floor comes away. Never stretch a post or lower the whole lot.
  const givingWay=Math.floor(12*clamp(clearing/.625)+1e-8)/12
  const rooms=plan.rooms.map((p,i)=>{
    const built=clamp((time-p.start)/(p.end-p.start))
    const age=ruined?1:clamp((time-p.end)*p.speed)
    const decay=weather(age)
    // Keep weathering continuous, but only move structural stock when
    // a construction load, repair or failure lands.
    let settle=0
    for(const [at,load] of buildingLoads)if(built>=at)settle=load
    for(const beat of wearBeats)if(decay>=beat)settle=beat===lastBeat?1:.22+.78*beat/lastBeat
    // The worn siding and shakes give way in three increasingly deep
    // slips. Spend some of the final settlement early, without extra sink.
    let load=0
    if(decay>=plan.slips[0][i])load=.045
    if(decay>=plan.slips[1][i])load=.115
    if(decay>=plan.slips[2][i])load=.22
    settle+=load*(1-settle)
    // Slow slips already happen beneath the repairs. A rotten sill gives
    // way rapidly as the final boards and bracing disappear.
    const failure=clamp((settle-.38)/.62)**1.7+.68*clamp((settle-.8)/.2)**2+1.38*givingWay**1.4
    const sag=p.sagLimit*clamp((settle-.10)/.90)+.20*failure
    let step=0
    if(p.fall)while(step<plan.beats.length&&decay>=plan.beats[step])step++
    const {corners,center}=settlementAt(p.loads,settle,failure,step,p.fall)
    const collapse=plan.collapse&&step===plan.beats.length
    return {...p,built,age,decay,settle,sag,corners,center,failure,step,collapse}
  })
  // Ground cover follows the house. Trees have a separate site clock.
  const regrowth=Math.floor(28*clamp((time-plan.buildSeconds)/(plan.clearAt-plan.buildSeconds))+1e-8)/28
  return {rooms,ruined,regrowth,removal,clearing:clamp(time/(plan.buildSeconds*.60))}
}

export type LifeState=ReturnType<typeof stateAt>

// The same permanent stock goes up in structural groups on every site.
// Each section skips the groups it doesn't use.
export const buildAt={
  Footings:.035,bracing:.105,joists:.175,Floors:.245,
  posts:.32,Structure:.405,frame:.49,infill:.585,
  Windows:.665,Cladding:.745,glass:.805,Roof:.865,Details:.93,
}
const buildingLoads=[
  [buildAt.joists,.063],[buildAt.posts,.10],[buildAt.frame,.135],
  [buildAt.Cladding,.17],[buildAt.Roof,.22]
]
const roofLoss=Array.from({length:16},(_,i)=>.21+(.99-.21)*i/16)
const lastBeat=.987
const repairBeats=[.06,.17,roofLoss[1],roofLoss[4],roofLoss[6]].filter(beat=>beat<weather(timing.maintenance))
// Keep the panes until late in the same weathering curve. Leave a few
// beats of open sills before the window coverings appear.
export const glassOut=roofLoss[12]
export const tarpAt=roofLoss[14]
const wearBeats=[...new Set([...repairBeats,...roofLoss,.12,.34,.55,.62,.86,.968,lastBeat])].sort((a,b)=>a-b)

// Invert the same weather curve for edits that assign time to specific
// failures. Precompute it, since the live house changes every frame.
function ageAtDamage(loss:number){
  let low=0,high=1
  for(let i=0;i<32;i++){
    const mid=(low+high)/2
    if(weather(mid)<loss)low=mid
    else high=mid
  }
  return high
}
export const fallAges=fallBeats.map(ageAtDamage)
export function damageAges(){
  const ages=slipBeats.map(t=>t*timing.livedSeconds/(timing.livedSeconds+timing.decaySeconds))
  for(const beat of new Set([...wearBeats,...fallBeats]))ages.push(ageAtDamage(beat))
  return ages.sort((a,b)=>a-b)
}

// End before the last timbers are carted off. Start at the next foundation.
export function visibleHouseTime(plan:Plan,time:number){
  const root=plan.rooms[0]
  const first=root.start+(root.end-root.start)*(buildAt.Floors+.001)
  return clamp(time,first,plan.clearAt+plan.clearSeconds*5/clearanceSteps)
}

export function schedule(batch:Batch,b:Building,plan:Plan,glass:boolean,morphing?:LifeState){
  const ids=new Map(plan.rooms.map((p,i)=>[p.id,i]))
  const xyz=batch.position
  // Keep posts on their own seed stream. Adding timber above a stone
  // foot must not change which rafters or wall boards rot first.
  let post=0,stock=0
  let start=0,range=0
  const pieces=batch.ends.map((end,i)=>{
    while(start>=batch.ranges[range].start+batch.ranges[range].count)range++
    const {id,stage}=batch.ranges[range]
    const room=ids.get(id)!
    const {scar,exposed,fall,direction}=plan.rooms[room]
    const f=b.layout.frames.get(id)!
    let x=0,y=0,z=0
    for(let v=start*3;v<end*3;v+=3){x+=xyz[v];y+=xyz[v+1];z+=xyz[v+2]}
    const n=end-start
    x/=n;y/=n;z/=n
    const [u,h,v]=f.toLocal([x,y,z])
    const cut=batch.piles.has(i)?'post/'+post++:stock++
    // In a moving plan, inserting a board changes every later cut index.
    // Anchor wear to the room instead so the missing patches travel with it.
    const key=morphing&&batch.roofKeys?.get(i)
    const grain=key ? hash(plan.seed,key)/4294967296 :
      morphing ? .5+.5*Math.sin(7*u+3*h+5*v) : random(plan.seed,'stock/'+id+'/'+cut)()
    // A recut roof keeps the same weak boards, even when a course stretches
    // past a noise peak or the ridge passes over a different support.
    const rot=key ? .12+.76*grain : clamp(.5+.24*Math.sin(scar+u*1.24+v*.42)+.18*Math.cos(v*1.41-h*.72-scar)+.16*(grain-.5))
    const tarp=batch.tarps.has(i),painted=batch.painted.has(i),muntin=batch.muntins.has(i)
    const roofTarp=batch.roofTarps.has(i),flue=batch.flues.has(i)
    const round=plan.rooms[room].round
    let born:number=buildAt[stage]
    const r=f.region
    const upper=h>r.wall*.5&&(stage==='Floors'||stage==='Details'&&r.deck==='balcony')
    if(batch.piles.has(i))born=buildAt.Footings
    else if(batch.joists.has(i))born=upper?buildAt.Structure:buildAt.joists
    else if(batch.rails.has(i))born=upper?buildAt.infill:buildAt.Structure
    else if(batch.stringers.has(i))born=upper?buildAt.frame:buildAt.Floors
    else if(batch.treads.has(i))born=upper?buildAt.infill:buildAt.posts
    else if(batch.decking.has(i)||stage==='Floors')born=upper?buildAt.frame:buildAt.Floors
    else if(stage==='Footings')born=buildAt.bracing
    else if(batch.uprights.has(i))born=buildAt.posts
    else if(batch.rafters.has(i)){
      // Shells grow in courses. The outside rim carries the radial members.
      const upperRib=r.roof==='dome'?h>=r.wall*r.floors+r.rise*.50:
        round&&Math.hypot(u/(r.span*.5),v/(r.depth*.5))<=.84
      born=upperRib||batch.infill.has(i)?buildAt.infill:buildAt.frame
    }else if(glass&&stage==='Windows')born=buildAt.glass
    else if(flue)born=buildAt.Details
    else if(roofTarp)born=buildAt.infill
    // Preserve some roof and siding when the frame will give way, so
    // those boards fall with the room instead of vanishing beforehand.
    const resistance=clamp(rot-exposed)
    const band=fallBand(direction,x,z)
    const overhead=stage==='Roof'||batch.plates.has(i)
    // A vent or monitor has no freestanding floor below it.
    const roof=overhead||plan.rooms[room].rooftop
    const base=!roof&&!upper&&(stage==='Footings'||stage==='Floors'||stage==='Details'&&
      (batch.decking.has(i)||batch.joists.has(i)||batch.piles.has(i)||batch.stringers.has(i)||batch.treads.has(i)))
    // A sheltered run of siding survives as a panel, especially opposite
    // the failed corner. Keep enough roof skin to see the rafters give way.
    const yielding=plan.clearSeconds>0||!!fall
    const fail=(first:number,last:number,limit=1)=>{
      if(resistance>limit)return 2
      const target=first+(last-first)*resistance/limit
      return wearBeats.find(beat=>beat>=target)??lastBeat
    }
    let lost=2
    // The hearth goes cold before abandonment. Its pipe comes away with
    // the roof, leaving the iron body and household goods in the wreckage.
    if(glass||muntin)lost=glassOut
    else if(flue)lost=roofLoss[10]
    else if(batch.furnishings.has(i))lost=2
    else if(!tarp&&!roofTarp){
      if(plan.collapse){
        const limit=batch.braces.has(i)?.77:batch.rafters.has(i)?.29:
          stage==='Roof'?.52:stage==='Structure'?.11:
          stage==='Cladding'?.26:stage==='Details'?.61:0
        const late=stage==='Cladding'||stage==='Structure'&&!batch.braces.has(i)
        if(limit)lost=fail(late?.62:batch.rafters.has(i)?.45:stage==='Roof'?.21:.27,.99,limit)
      }else if(batch.braces.has(i))lost=fail(.33,.94,.69)
      else if(batch.rafters.has(i)){
        const limit=batch.infill.has(i)?(yielding?.44:.65):(yielding?.20:.36)
        lost=fail(.55,.94,limit)
      }
      else if(stage==='Roof')lost=fail(.21,.90,yielding?.55:1)
      else if(stage==='Cladding')lost=fail(.36,.94,yielding?.61-.105*band:.79)
      else if(stage==='Details'&&!batch.piles.has(i)&&!batch.joists.has(i)&&!batch.stringers.has(i))
        lost=fail(.43,.93)
    }
    // The roof over a failed bay falls onto a still recognisable wall.
    // Treat the top plate as part of the roof, never as its own support.
    const level=roof?3:batch.piles.has(i)||stage==='Footings'?2:base?5:4
    const fallAt=fall&&band<fall.extent?band+level:Infinity
    // During clearance all remaining bays buckle together. The roof lands
    // first, then the walls and remaining supports. Clear rubble in loads.
    const spent=Number.isFinite(fallAt)&&(batch.piles.has(i)||batch.braces.has(i)||batch.uprights.has(i))
    // The sill ring is built in Footings. Interior joists belong to Floors.
    // Strip the decking first, then the exposed joists, then the sill ring.
    const footprint=base&&stage==='Footings'&&!spent&&(batch.joists.has(i)||batch.piles.has(i))
    const floorFrame=base&&stage==='Floors'&&batch.joists.has(i)
    const clearAt=spent?.375:tarp?(roof?.25:.5):footprint?1:floorFrame?.875:roof?.625:.75
    const piece={room,start,end,stage,born,lost,fallAt,overhead,roof,base,footprint,clearAt,tarp,roofTarp,
      spillAt:batch.hanging.has(i)?roofLoss[10]:2,patchAt:2,patchOffset:undefined as P|undefined,
      covered:roofTarp&&random(plan.seed,'rain')()<.62,painted,rot}
    start=end
    return piece
  })
  // Give each furnishing the same failure beat as its patch of floor.
  // Otherwise a table can lose its legs while a row of bowls floats above.
  for(const {first,end} of batch.furnitureGroups){
    const {fall}=plan.rooms[pieces[first].room]
    if(!fall)continue
    const begin=pieces[first].start,limit=pieces[end-1].end
    let x=0,z=0
    for(let v=begin*3;v<limit*3;v+=3){x+=xyz[v];z+=xyz[v+2]}
    const band=fallBand(fall,x/(limit-begin),z/(limit-begin))
    for(let j=first;j<end;j++)pieces[j].fallAt=band<fall.extent?band+5:Infinity
  }
  if(!glass){
    // Bring forward a handful of failing outer boards, leaving load-bearing
    // timbers in place. The same beats drive corner settlement above.
    const boards=pieces.filter((p,i)=>
      (p.stage==='Cladding'||p.stage==='Roof')&&p.lost<1&&!p.tarp&&!p.roofTarp&&
      !batch.rafters.has(i)&&!batch.uprights.has(i)&&!batch.plates.has(i)&&
      !batch.braces.has(i)&&!batch.infill.has(i)&&!batch.flues.has(i)&&
      batch.surface[3*p.start+1]===0&&batch.surface[3*p.start+2]>.75)
    boards.sort((a,b)=>b.rot-a.rot)
    for(let i=0;i<Math.min(6,boards.length);i++){
      const p=boards[i]
      p.lost=Math.min(p.lost,plan.slips[i%plan.slips.length][p.room])
    }
    // A moving pose is sampled only once. The roof contact graph can only
    // affect the late failures, and cloth repairs need a broken roof.
    if(!morphing||morphing.rooms.some(r=>r.decay>=.56&&!r.collapse))limitUnsupportedRoof(batch,pieces,plan)
  }
  if(!morphing||morphing.rooms.some(r=>r.decay>=.21&&r.decay<roofLoss[14])){
    for(const i of batch.roofTarps)repairRoof(batch,pieces,pieces[i])
  }
  return pieces
}
export type Piece=ReturnType<typeof schedule>[number]

// Trace a sparse set of points on the taut part of this particular sheet
// into the same roof. A missing board elsewhere cannot trigger a repair.
function repairRoof(batch:Batch,pieces:Piece[],sheet:Piece){
  const xyz=batch.position
  const up=new Vector3(),point=new Vector3()
  const last=sheet.start+.60*(sheet.end-sheet.start)
  for(let i=sheet.start;i<last;i+=3)up.add(point.fromArray(batch.normal,i*3))
  up.normalize()
  if(up.y<0)up.negate()
  const samples:Ray[]=[]
  for(let i=sheet.start;i<last;i+=9){
    point.fromArray(xyz,i*3).addScaledVector(up,.38)
    samples.push(new Ray(point.clone(),up.clone().negate()))
  }
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  let first=Infinity
  for(const [j,p] of pieces.entries()){
    if(p.stage!=='Roof'||p.room!==sheet.room||p.lost>=Math.min(first,.79)||
      batch.rafters.has(j)||batch.muntins.has(j)||batch.flues.has(j))continue
    let hits=0
    for(const ray of samples){
      for(let i=3*p.start;i<p.end*3;i+=9){
        a.fromArray(xyz,i);b.fromArray(xyz,i+3);c.fromArray(xyz,i+6)
        if(ray.intersectTriangle(a,b,c,false,point)&&point.distanceTo(ray.origin)<.55){
          hits++
          break
        }
      }
      if(hits>=2){first=p.lost;break}
    }
  }
  if(Number.isFinite(first)){
    sheet.patchAt=first+.05
    sheet.patchOffset=up.multiplyScalar(.158).toArray()
  }
}

// Once the roof starts coming apart, a ridge or shingle can only last as
// long as a path of touching stock back to the walls. Precompute the last
// surviving path once per room. Project on diagonal axes too, so opposite
// slopes that share a bounding box don't prop up one another.
function limitUnsupportedRoof(batch:Batch,pieces:Piece[],plan:Plan){
  const xyz=batch.position
  const stock=pieces.flatMap((p,i)=>{
    if(p.lost<=.56||p.tarp||p.roofTarp||batch.muntins.has(i)||!['Structure','Cladding','Windows','Roof'].includes(p.stage))return []
    const lo=new Float32Array(9).fill(Infinity),hi=new Float32Array(9).fill(-Infinity)
    for(let j=p.start*3;j<p.end*3;j+=3){
      const x=xyz[j],y=xyz[j+1],z=xyz[j+2]
      const projections=[x,y,z,x+z,x-z,x+y,x-y,y+z,y-z]
      for(let k=0;k<lo.length;k++){
        lo[k]=Math.min(lo[k],projections[k])
        hi[k]=Math.max(hi[k],projections[k])
      }
    }
    // A fallen wall no longer carries roof loads, even while its pieces
    // are visible in the pile. Propagate the last *standing* connection.
    const standing=Math.min(p.lost,fallBeats[p.fallAt-1]??Infinity)
    return [{p,lo,hi,links:[] as number[],standing,support:p.overhead ? .56 : standing}]
  }).sort((a,b)=>a.lo[0]-b.lo[0])
  const queue:number[]=[]
  for(let i=0;i<stock.length;i++){
    const a=stock[i]
    if(!a.p.overhead)queue.push(i)
    neighbours:for(let j=i+1;j<stock.length;j++){
      const b=stock[j]
      if(b.lo[0]>a.hi[0]+.14)break
      if(a.p.room!==b.p.room||!a.p.overhead&&!b.p.overhead)continue
      for(let k=1;k<a.lo.length;k++){
        const gap=k<3 ? .14 : .2
        if(a.lo[k]>b.hi[k]+gap||b.lo[k]>a.hi[k]+gap)continue neighbours
      }
      a.links.push(j)
      b.links.push(i)
    }
  }
  for(let j=0;j<queue.length;j++){
    const a=stock[queue[j]]
    for(const i of a.links){
      const b=stock[i],limit=Math.min(b.standing,a.support)
      if(limit>b.support){b.support=limit;queue.push(i)}
    }
  }
  for(const {p,support,standing} of stock)if(p.overhead&&support<standing){
    const beat=fallBeats.indexOf(support)
    if(beat>=0&&plan.rooms[p.room].fall)p.fallAt=beat+1
    else p.lost=support
  }
}
export function present(p:Piece,room:LifeState['rooms'][number]){
  if(room.step>=p.fallAt&&(p.tarp||p.roofTarp))return false
  if(p.roofTarp)return (p.covered&&room.built>=p.born&&room.built<buildAt.Roof)||(room.decay>=p.patchAt&&room.decay<roofLoss[14])
  return p.tarp?room.decay>=tarpAt:room.built>=p.born&&room.decay<p.lost
}
