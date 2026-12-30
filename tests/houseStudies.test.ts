import {expect,it} from 'vitest'
import {coverOrder,library} from '../src/model/library'
import {generate} from '../src/model/generate'
import {MeshBasicMaterial} from 'three/webgpu'
import {buildAt,lifePlan,restored,schedule,timing,visibleHouseTime} from '../src/model/lifetime'
import {planRepairs,sharedRepairSites} from '../src/model/repairs'
import {makeStudy,studyOrder,favoriteCount} from '../src/model/housePairs'
import {assemblyMesh} from '../src/view/assemblyMesh'
import {sharedSite} from '../src/model/sharedSite'
import {BatchPlayback,runDuration,morphSeconds,batches,batchAt,slideTime,playbackAge,playbackTime,zenith,leaveBatch,batchCollapse,throughTurn,batchInk,batchProgress,batchTime,batchSeconds,batchTiming,batchLife,boomBeat,boomDesign,boomStage,boomStages,hasFourStages,morphBatch} from '../src/model/houseStudies'

const site=sharedSite(library)
const house=(number:number)=>restored(site.placements.get(library[number-1])!)

const builtAt=batchTiming.build
const rubbleAt=builtAt+batchTiming.age
const leg=rubbleAt+batchTiming.clear
const finished=builtAt/leg

it('spends one eased slide on every transition and fixed time on the two ends',()=>{
  const player=new BatchPlayback()
  expect(throughTurn(.1)).toBeLessThan(.04)
  expect(throughTurn(.9)).toBeGreaterThan(.96)
  for(const legs of [1,2,3,4]){
    player.start(legs)
    expect(player.age).toBe(0)
    player.advance(zenith.start,legs)
    expect(player.shape).toBe(0)
    expect(player.age).toBe(finished)
    for(let i=0;i<legs;i++){
      player.advance(morphSeconds/2,legs)
      expect(player.shape).toBeCloseTo((i+.5)/legs)
      expect(player.age).toBeLessThan(finished)
      player.advance(morphSeconds/2,legs)
      expect(player.shape).toBeCloseTo((i+1)/legs)
      expect(player.age).toBe(finished)
    }
    player.advance(.4,legs)
    expect(player.shape).toBeCloseTo(1)
    expect(player.age).toBeGreaterThan(finished)
    expect(player.advance(batchSeconds-batchTiming.loop-.4+.007,legs)).toBeCloseTo(.007)
    expect(runDuration(legs+1)-runDuration(legs)).toBeCloseTo(morphSeconds)
  }
})

it('plays Age on a fixed drawing and Structure across cuts at one fixed age',()=>{
  const p=new BatchPlayback()
  p.start(4,1)
  p.scrub('structure',.37)
  const age=p.age
  p.advance(.6,4)
  expect(p.shape).toBe(.37)
  expect(p.age).toBeCloseTo(age+.1)
  p.advance(batchSeconds,4)
  expect(p.shape).toBe(.37)
  expect(p.age).toBeCloseTo(age+.1)
  p.scrub('age',.22)
  expect(p.paused).toBe(true)
  p.advance(10,4)
  expect([p.shape,p.age]).toEqual([.37,.22])
  p.structurePlaying=true
  p.advance(.6,4)
  expect(p.shape).toBeCloseTo(.47)
  expect(p.age).toBe(.22)
  const extra=p.advance(.53*4*morphSeconds+.03,4)
  expect(extra).toBeCloseTo(.03)
  p.start(2,extra)
  expect(p.age).toBe(.22)
  expect(p.shape).toBeCloseTo(.01)
  p.agePlaying=true
  p.advance(.01,2)
  expect(p.age).toBeGreaterThan(.22)
  expect(p.age).toBeLessThan(finished)
  p.advance(.5,2)
  expect(p.shape).toBeGreaterThan(.01)
})

it('resumes a worn house without snapping to the last drawing',()=>{
  const p=new BatchPlayback()
  p.scrub('structure',.31)
  p.scrub('age',.67)
  p.structurePlaying=p.agePlaying=true
  p.advance(.06,3)
  expect(p.shape).toBe(.31)
  expect(p.age).toBeGreaterThan(.67)
  expect(p.advance(1,3)).toBeGreaterThan(0)
})

it('advances continuously, carrying fractional frames through favorites and the full library',()=>{
  expect(leg).toBe(batchSeconds)
  for(const count of [favoriteCount,studyOrder.length]){
    let cursor={index:0,time:0}
    for(let i=0;i<count;i++){
      expect(cursor.index).toBe(i)
      expect(batchProgress(cursor.time)).toBe(0)
      for(let frame=0;frame<leg*60;frame++){
        const p=batchProgress(cursor.time)
        expect(cursor.index).toBe(i)
        expect(p).toBeCloseTo(batchProgress(frame/60))
        expect(batchProgress(cursor.time+1/60)-p).toBeCloseTo(1/(60*leg))
        cursor=batchAt(cursor.index,cursor.time+1/60,count)
      }
    }
    expect(cursor.index).toBe(0)
    expect(cursor.time).toBeCloseTo(0)
    expect(batchAt(count-1,2*leg+.04,count).index).toBe(1)
    expect(batchAt(count-1,2*leg+.04,count).time).toBeCloseTo(.04)
  }
})

it('finishes Structure before the last impacts and scrubs each slider on its own scale',()=>{
  for(const track of ['loop','age'] as const){
    for(const p of [0,.001,.12,finished,.51,.95,1])expect(batchProgress(batchTime(p,track),track)).toBeCloseTo(p)
  }
  expect(batchTime(1,'loop')).toBe(4.75)
  expect(batchProgress(batchTiming.loop/2,'loop')).toBe(.5)
  expect(batchProgress(batchTiming.loop/2)).toBeLessThan(.5)
  expect(batchProgress(rubbleAt,'loop')).toBe(1)
  expect(batchProgress(batchTiming.loop)).toBeLessThan(batchCollapse)
  expect(batchAt(0,batchTiming.loop,favoriteCount).index).toBe(0)
  expect(batchTime(0)).toBe(0)
  expect(batchTime(finished)).toBe(builtAt)
  expect(batchTime(1)).toBe(leg)
  expect(batchInk(0)).toBe(0)
  expect(batchInk(.5)).toBe(1)
  expect(batchInk(1)).toBe(0)
})

it('keeps the full manual Age range independent of the moving house',()=>{
  expect(zenith.end-zenith.start).toBeGreaterThan(leg/2)
  const d=house(7),layout=generate(d,true).layout
  for(let i=0;i<=360;i++){
    const seconds=i/60,age=playbackAge(seconds)
    expect(playbackTime(age,seconds)).toBeCloseTo(seconds)
    expect(playbackAge(playbackTime(i/360))).toBeCloseTo(i/360)
    const r=batchLife(d,layout,age).frame.rooms[0]
    if(seconds>=zenith.start&&seconds<=zenith.end){
      expect(age).toBe(finished)
      expect(r.built).toBe(1)
      expect(r.decay).toBe(0)
    }
    if(seconds<=batchTiming.loop)expect(r.step).toBe(0)
  }
  expect(playbackAge(rubbleAt)).toBe(batchCollapse)
})

it('opens the frame during every slide, finishes each design and only ages the last one',()=>{
  const d=house(7),layout=generate(d,true).layout
  for(const legs of [1,2,3,4]){
    const at=(seconds:number)=>{
      const shape=batchProgress(slideTime(seconds),'loop')
      const age=playbackAge(seconds,shape,legs)
      return batchLife(d,layout,age).frame.rooms[0]
    }
    const during=(t:number)=>at(zenith.start+t*(batchTiming.loop-zenith.start)/legs)
    expect(at(0).built).toBe(0)
    expect(slideTime(zenith.start)).toBe(0)
    for(let i=0;i<legs;i++){
      expect(during(i).built).toBe(1)
      expect(during(i+.5).built).toBeGreaterThan(buildAt.frame)
      expect(during(i+.5).built).toBeLessThan(buildAt.Cladding)
      expect(during(i+1).built).toBe(1)
      expect(during(i+1).decay).toBe(0)
    }
    expect(slideTime(zenith.end)).toBe(batchTiming.loop)
    expect(at(zenith.end).built).toBe(1)
    expect(at(zenith.end+.15).decay).toBeGreaterThan(0)
    expect(at(rubbleAt).collapse).toBe(true)
  }
})

it('rounds the transitions and always reaches bare ground on a skip',()=>{
  expect(throughTurn(0)).toBe(0)
  expect(throughTurn(.5)).toBe(.5)
  expect(throughTurn(1)).toBe(1)
  for(let i=0;i<100;i++)expect(throughTurn((i+1)/100)).toBeGreaterThan(throughTurn(i/100))
  for(const from of [0,.5,zenith.start-.01,zenith.start,3,5,leg-.001,leg]){
    let t=from
    for(let i=0;i<60;i++)t=leaveBatch(t,1/60)
    expect(t).toBe(from<zenith.start?0:leg)
    expect(batchInk(batchProgress(t))).toBe(0)
  }
})

it('keeps fallen roof stock still across recuts, clears it, and starts the next life empty',()=>{
  const loop=makeStudy(studyOrder[0],house)
  const material=new MeshBasicMaterial(),solid=assemblyMesh(material)
  const collapsed=loop.sample(loop.seconds,true)
  const final=generate(collapsed,'moving')
  let landedPositions:Float32Array|undefined
  function draw(t:number){
    const shape=batchProgress(playbackTime(t),'loop')
    const d=shape===1?collapsed:loop.sample(shape*loop.seconds,true)
    const b=shape===1?final:generate(d,'moving')
    const {frame,plan}=batchLife(d,b.layout,t)
    solid.updateLife(b,plan,frame)
    const g=solid.mesh.geometry,indices=g.index!.array.subarray(0,g.drawRange.count)
    if(t===batchCollapse)landedPositions=new Float32Array(g.attributes.position.array)
    if(frame.removal&&landedPositions){
      const xyz=g.attributes.position.array
      // All surviving pieces must retain the exact pose and size they landed at.
      expect(indices.every(v=>xyz[v*3]===landedPositions![v*3]&&xyz[v*3+1]===landedPositions![v*3+1]&&
        xyz[v*3+2]===landedPositions![v*3+2])).toBe(true)
    }
    // Before the loop closes, some roof repairs are still in the buffer
    // between the generated stock and the first detached board.
    const jobs=frame.rooms.some(r=>r.decay>0&&!r.collapse)?
      planRepairs(b.solid,schedule(b.solid,b,plan,false,frame),plan):[]
    const start=jobs.reduce((n,patch)=>n+patch.position.length/3,b.solid.count)
    const landed=Array.from(indices).filter(v=>v>=start)
    return {count:indices.length,first:landed.length?g.attributes.position.array.slice(landed[0]*3,landed[0]*3+9):null}
  }
  const a=draw(.81)
  expect(a.first).not.toBeNull()
  expect(draw(batchCollapse).first).toEqual(a.first)
  const counts=Array.from({length:31},(_,i)=>draw(batchProgress(rubbleAt+i/60)).count)
  expect(new Set(counts).size).toBe(6)
  expect(counts.every((n,i)=>i===0||n<=counts[i-1])).toBe(true)
  expect(counts.at(-1)).toBe(0)
  expect(draw(0).count).toBe(0)
  solid.mesh.geometry.dispose()
  material.dispose()
})

it('moves from the first shape to the last before collapse for every favorite',()=>{
  for(const index of studyOrder.slice(0,favoriteCount)){
    const loop=makeStudy(index,house)
    for(const p of [0,finished,.5,.93,1]){
      const progress=batchProgress(batchTime(p))
      const d=loop.sample(batchProgress(batchTime(p),'loop')*loop.seconds,true)
      const {frame}=batchLife(d,generate(d,'moving').layout,progress)
      expect(frame.rooms.length).toBeGreaterThan(0)
      if(p===0)expect(frame.rooms[0].built).toBeLessThan(buildAt.Floors)
      if(p===finished)expect(frame.rooms.every(r=>r.built===1)).toBe(true)
      if(p===1)expect(frame.rooms.every(r=>r.collapse)).toBe(true)
    }
    expect(loop.sample(loop.seconds,true)).not.toEqual(loop.stops[0])
  }
},15000)

it('builds the moving house from its piers through repairs and collapse, then advances',()=>{
  const sampleAt=(seconds:number)=>batchAt(0,seconds,favoriteCount)
  const loops=studyOrder.slice(0,3).map(index=>makeStudy(index,house))
  const keys=loops.map(loop=>sharedRepairSites(loop.stops.map(d=>generate(d,'moving').solid)))
  const material=new MeshBasicMaterial()
  const solid=assemblyMesh(material),windows=assemblyMesh(material,true)
  function sample(time:number){
    const cursor=sampleAt(time),loop=loops[cursor.index],age=batchProgress(cursor.time)
    const d=loop.sample(batchProgress(cursor.time,'loop')*loop.seconds,true)
    const b=generate(d,'moving')
    b.solid.repairSites=b.solid.repairSites!.filter(site=>keys[cursor.index].has(site.key))
    const {plan,frame}=batchLife(d,b.layout,age)
    solid.updateLife(b,plan,frame)
    windows.updateLife(b,plan,frame)
    const g=solid.mesh.geometry,xyz=g.attributes.position.array
    const indices=g.index!.array.subarray(0,g.drawRange.count)
    let high=-Infinity,low=Infinity,patches=0
    for(const v of indices){
      if(v>=b.solid.count)patches++
      const i=v*3,h=xyz[i+1]-b.layout.ground(xyz[i],xyz[i+2])
      high=Math.max(high,h)
      low=Math.min(low,h)
    }
    return {room:frame.rooms[0],high,low,patches,glass:windows.mesh.visible,
      vertices:indices.length,span:d.parts[0].span}
  }
  const base=sample(0),piers=sample(.12),skeleton=sample(builtAt*.55),fresh=sample(builtAt)
  expect(base.vertices).toBe(0)
  expect(base.room.built).toBe(0)
  expect(piers.vertices).toBeGreaterThan(0)
  expect(base.room.built).toBeLessThan(buildAt.joists)
  expect(skeleton.vertices).toBeGreaterThan(base.vertices)
  expect(skeleton.room.built).toBeGreaterThan(buildAt.frame)
  expect(skeleton.glass).toBe(false)
  expect(fresh.vertices).toBeGreaterThan(skeleton.vertices)
  expect(fresh.glass).toBe(true)
  const home=sample(builtAt+batchTiming.age*.4),failing=sample(builtAt+batchTiming.age*.72)
  expect(fresh.vertices).toBeGreaterThan(0)
  expect(fresh.room.built).toBe(1)
  expect(sample(leg).room.decay).toBe(0)
  expect(sample(leg).glass).toBe(false)
  expect(home.glass).toBe(true)
  expect(home.patches).toBeGreaterThan(0)
  expect(failing.room.sag).toBeGreaterThan(home.room.sag)
  expect(failing.room.step).toBeGreaterThan(0)
  expect(failing.room.collapse).toBe(false)
  const rubble=[0,1,2].map(i=>sample(i*leg+rubbleAt))
  expect(new Set(rubble.map(s=>s.span)).size).toBe(3)
  for(const pose of rubble){
    expect(pose.room.collapse).toBe(true)
    expect(pose.glass).toBe(false)
    expect(pose.vertices).toBeGreaterThan(home.vertices*.3)
    expect(pose.high).toBeLessThan(.8)
    expect(pose.low).toBeGreaterThan(-.00001)
  }
  const cleared=sample(leg-1/60)
  expect(cleared.room.collapse).toBe(true)
  expect(cleared.vertices).toBeLessThan(rubble[0].vertices*.1)
  expect(sample(leg).vertices).toBe(0)
  expect(sample(leg).room.built).toBeLessThan(buildAt.joists)
  expect(sample(leg+builtAt).glass).toBe(true)
  expect(sample(rubbleAt)).toEqual(rubble[0])
  expect(sample(favoriteCount*leg)).toEqual(base)
  solid.mesh.geometry.dispose()
  windows.mesh.geometry.dispose()
  material.dispose()
})

it('shows all four walls tipping before cleanup',()=>{
  const d=house(7),layout=generate(d,true).layout
  const at=(time:number)=>batchLife(d,layout,batchProgress(time)).frame.rooms[0]
  expect(at(0).built).toBeLessThan(buildAt.Floors)
  expect(at(builtAt).built).toBe(1)
  expect(at(rubbleAt).collapse).toBe(true)
  expect(at(rubbleAt-.2).collapse).toBe(false)
  expect(at(rubbleAt-.4).step).toBeLessThan(7)
  const steps=new Set<number>()
  for(let i=0;i<=420;i++){
    const {frame}=batchLife(d,layout,i/420)
    const r=frame.rooms[0]
    expect(r.built).toBeGreaterThanOrEqual(0)
    steps.add(r.step)
  }
  expect([...steps]).toEqual([0,1,2,3,3.5,4,4.5,5,5.5,6,6.5,7,8])
  const plan=lifePlan(house(53),timing.buildSeconds,timing.clearSeconds,'mixed')
  expect(visibleHouseTime(plan,0)).toBeGreaterThan(plan.rooms[0].start)
  expect(visibleHouseTime(plan,plan.duration)).toBeLessThan(plan.duration)
})

it('attaches each roof patch to the same plank and repair date while the gable changes pitch',()=>{
  const gables=makeStudy(studyOrder[0],house)
  const keys=sharedRepairSites(gables.stops.map(d=>generate(d,'moving').solid))
  function patches(seconds:number){
    const d=gables.sample(seconds),b=generate(d,'moving'),batch=b.solid
    const {plan,frame}=batchLife(d,b.layout,.5)
    batch.repairSites=batch.repairSites!.filter(s=>keys.has(s.key))
    const pieces=schedule(batch,b,plan,false,frame)
    const jobs=planRepairs(batch,pieces,plan)
    return jobs.filter(job=>pieces[job.source].stage==='Roof').map(job=>({
      key:batch.repairSites!.find(s=>s.source===job.source)!.key,at:job.at,
    }))
  }
  const start=patches(0)
  expect(start.length).toBeGreaterThan(1)
  for(const time of [.1,.45,28/60,.55,.9,1.8,2.1,2.3,2.9,3.7,4.15,4.2])expect(patches(time)).toEqual(start)
})

it('uses four cuts with solid walls before openings and no early roof glass',()=>{
  for(const [i,stage] of boomStages.entries()){
    expect(boomStage(i*boomBeat)).toBe(stage)
    expect(boomStage((i+1)*boomBeat-.00001)).toBe(stage)
  }
  for(const id of coverOrder.filter(hasFourStages)){
    const d=house(id+1)
    for(const stage of boomStages){
      const b=generate(boomDesign(d,stage),true,false,stage)
      const volumes=b.space.volumes
      expect(b.solid.ranges.some(r=>r.stage==='Roof')).toBe(stage!=='walls')
      expect(volumes.some(p=>p.kind==='window')).toBe(stage==='windows')
      expect(volumes.some(p=>p.kind==='door')).toBe(stage==='door'||stage==='windows')
      if(stage==='walls'||stage==='roof')expect(b.panes.count).toBe(0)
    }
  }
},15000)

it('keeps each room and material kit and ends on the final design',()=>{
  for(const {ids} of batches){
    const designs=ids.map(house)
    const {sample,seconds,stops}=morphBatch(designs)
    const step=seconds/(designs.length-1)
    expect(sample(seconds)).toEqual(stops.at(-1))
    for(const [i,d] of designs.slice(0,-1).entries()){
      const start=sample(i*step)
      const middle=sample((i+.5)*step)
      const next=designs[i+1]
      expect(middle.seed).toBe(designs[0].seed)
      expect(generate(middle,true).layout.active).toHaveLength(d.parts.length)
      for(const [j,r] of d.parts.entries()){
        const p=middle.parts[j],kit=designs[0].parts[j]
        expect([p.roof,p.plan,p.window,p.door,p.cladding]).toEqual([r.roof,r.plan,kit.window,kit.door,kit.cladding])
        for(const key of ['span','depth','x','y','z','rise','wall','flare'] as const){
          expect(start.parts[j][key]).toBeCloseTo(r[key],6)
          expect(p[key]).toBeCloseTo((r[key]+next.parts[j][key])/2,6)
        }
      }
    }
  }
})

it('rejects incompatible envelopes, reversed roles and mismatched counts',()=>{
  for(const pair of [[4,7],[1,21],[21,6]]){
    expect(()=>morphBatch(pair.map(house))).toThrow(/matching footprint/)
  }
})
