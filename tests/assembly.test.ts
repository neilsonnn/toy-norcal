import {expect,it} from 'vitest'
import {coverOrder,library} from '../src/model/library'
import {generate} from '../src/model/generate'
import {lifePlan,restored,stateAt,timing} from '../src/model/lifetime'
import {sharedSite} from '../src/model/sharedSite'
import {assemblyCuts,cutDesign,cutSeconds,assemblyDesign,assemblyDuration,destructionTime,assemblyFrame,assemblyIndex,assemblyOrder,assemblySeconds,localTime,wireAccent} from '../src/view/assembly'

const site=sharedSite(library)
const recipe=(id:number)=>restored(site.placements.get(library[id-1])!)
const evaluate=(id:number,t:number)=>{
  const design=assemblyDesign(recipe(id),t)
  const b=generate(design,true)
  const times=new Map(b.layout.active.map((f,i)=>[f.region.id,localTime(t,i)]))
  const indices=new Uint32Array(b.solid.count)
  const count=assemblyIndex(b.solid,times,indices)
  return {b,visible:indices.subarray(0,count)}
}

it('cuts moving floors and walls during the volume animation, before the last room joins',()=>{
  const start=evaluate(25,.1),frame=evaluate(25,.88)
  expect(start.b.layout.active).toHaveLength(1)
  expect(start.visible.length).toBeGreaterThan(0)
  expect(frame.b.layout.active).toHaveLength(3)
  expect(frame.visible.length).toBeGreaterThan(start.visible.length)
  expect(frame.b.layout.active[0].region.wall).toBeGreaterThan(start.b.layout.active[0].region.wall)
  expect(frame.b.space.supports[0].head).not.toEqual(start.b.space.supports[0].head)
  for(const {b,visible} of [start,frame])expect(visible.every(i=>i<b.solid.count)).toBe(true)
})

it('recuts roof, walls and glazing during the same scrub, including in reverse',()=>{
  const early=evaluate(25,1.42),late=evaluate(25,1.95)
  expect(early.b.layout.active[0].region.rise).toBeLessThan(late.b.layout.active[0].region.rise)
  expect(early.b.solid.count).not.toBe(late.b.solid.count)
  expect(early.b.panes.count).toBeGreaterThan(0)
  expect(early.b.panes.position).not.toEqual(late.b.panes.position)
  const window=(model:typeof early)=>model.b.space.volumes.find(v=>v.kind==='window')!.points
  expect(window(early)).not.toEqual(window(late))
  const again=evaluate(25,1.42)
  expect(window(again)).toEqual(window(early))
  expect(again.b.solid.position.every((x,i)=>x===early.b.solid.position[i])).toBe(true)
})

it('finishes at the exact original recipe for every house and keeps scrubs independent',()=>{
  const ids=assemblyOrder(coverOrder)
  expect(ids.slice(0,3)).toEqual([24,56,39])
  expect(ids.slice().sort()).toEqual(coverOrder.slice().sort())
  const end=assemblyFrame(assemblySeconds)
  expect(end.overlay.opacity).toBe(0)
  for(const id of ids){
    const source=recipe(id+1),copy=structuredClone(source)
    const midway=assemblyDesign(source,1.08)
    expect(midway.parts[0].span).toBeLessThan(source.parts[0].span)
    expect(assemblyDesign(source,end.seconds)).toBe(source)
    expect(source).toEqual(copy)
  }
})

it('uses identical moving volumes but reveals finished stock immediately when the cycle is off',()=>{
  const source=recipe(25)
  for(const t of [0,.18,.34,.56,1.1,1.7,2.5,3.5]){
    const built=assemblyFrame(t,false),staged=assemblyFrame(t,true)
    expect(built.seconds).toBe(staged.seconds)
    expect(built.overlay.opacity).toBe(.45)
    expect(built.overlay.seconds).toBe(staged.overlay.seconds)
    const b=generate(assemblyDesign(source,built.seconds),true)
    expect(b.layout.active.length).toBe(t<.2?1:t<.4?2:3)
    const count=(clock:number)=>{
      const times=new Map(b.layout.active.map((f,i)=>[f.region.id,localTime(clock,i)]))
      return assemblyIndex(b.solid,times,new Uint32Array(b.solid.count))
    }
    expect(count(built.buildTime)).toBe(count(assemblySeconds))
    if(t<1.7)expect(count(built.buildTime)).toBeGreaterThan(count(staged.buildTime))
  }
  expect(assemblyFrame(assemblySeconds,false).destruction).toBe(false)
})

it('fades the drawing once the final room is built and keeps it off during collapse',()=>{
  for(const count of [1,2,3]){
    const finish=2.32+.2*(count-1)
    expect(assemblyFrame(finish,true,count).overlay.opacity).toBe(.45)
    expect(assemblyFrame(finish+.21,true,count).overlay.opacity).toBeCloseTo(.225)
    expect(assemblyFrame(finish+.43,true,count).overlay.opacity).toBe(0)
    expect(assemblyFrame(assemblySeconds,false,count).overlay.opacity).toBe(.45)
  }
  const plan=lifePlan(recipe(25),timing.buildSeconds,timing.clearSeconds,'mixed',true)
  const end=assemblyDuration(true)
  for(const seconds of [0,1,3.2,assemblySeconds,4,4.5,end]){
    const frame=assemblyFrame(seconds,true)
    expect(frame.destruction).toBe(seconds>=assemblySeconds)
    expect(frame.overlay.opacity).toBe(seconds<2.32?.45:0)
  }
  expect(destructionTime(plan,assemblySeconds)).toBe(plan.buildSeconds)
  expect(stateAt(plan,destructionTime(plan,end-.15)).removal).toBeGreaterThan(0)
  expect(stateAt(plan,destructionTime(plan,end)).removal).toBe(1)
})

it('samples uninterrupted motion between frames and pulses only the active wires',()=>{
  const source=recipe(25)
  // Probe between two 60 Hz instants as well as on the rendered frames.
  const at=(t:number)=>assemblyDesign(source,assemblyFrame(t,false).seconds).parts[0]
  for(const [part,key,a,b] of [
    ['floor','depth',.12,1.18],['walls','wall',.19,1.49],
    ['roof','rise',.66,2.23],['openings','width',.93,1.97],
  ] as const){
    let previous=at(a)[key],peak=0
    for(let i=1;i<=120;i++){
      const t=a+(b-a)*i/120
      const value=at(t)[key]
      expect(value).toBeGreaterThan(previous)
      previous=value
      peak=Math.max(peak,wireAccent(t,part))
    }
    expect(peak).toBeGreaterThan(.99)
    expect(wireAccent(b,part)).toBe(0)
  }
  expect(wireAccent(.75,'walls')).toBeGreaterThan(.9)
  expect(wireAccent(.75,'roof')).toBe(0)
})

it('cuts directly to complete houses or adds one finished room at a time',()=>{
  const houses=assemblyOrder(coverOrder).map(id=>recipe(id+1))
  const shots=assemblyCuts(houses,false)
  expect(shots.length).toBe(houses.length)
  expect(cutSeconds*60).toBe(30)
  for(const {index,rooms} of shots)expect(cutDesign(houses[index],rooms)).toBe(houses[index])
  for(const {index,rooms} of assemblyCuts(houses,true)){
    const house=houses[index],partial=cutDesign(house,rooms)
    expect(partial.parts.filter(r=>!r.hidden)).toEqual(house.parts.filter(r=>!r.hidden).slice(0,rooms))
  }
})
