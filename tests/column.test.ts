import {describe,expect,it} from 'vitest'
import {columnFrame,columnGrove,columnSeconds,cleanCabins,columnPreset} from '../src/model/column'
import {coverOrder,filmOrder,library} from '../src/model/library'
import {lifePlan,restored,stateAt,buildAt} from '../src/model/lifetime'
import {generate} from '../src/model/generate'
import {sharedSite} from '../src/model/sharedSite'
import {siteField} from '../src/model/siteField'

describe('three simultaneous lives',()=>{
  const docs=filmOrder.map(i=>library[i])
  const {reference,placements}=sharedSite(docs)
  it('starts the frame under the full plan, clears the plan on frame twelve, and reaches rubble',()=>{
    const plan=lifePlan(placements.get(docs[0])!,.8,.4,'mixed')
    const frames=Array.from({length:60},(_,i)=>columnFrame(plan,i/60))
    const states=frames.map(({time})=>stateAt(plan,time))
    expect(frames.filter(f=>f.overlay)).toHaveLength(12)
    expect(frames[11].overlay).toBe(true)
    expect(frames[12].overlay).toBe(false)
    expect(states[0].rooms[0].built).toBeGreaterThanOrEqual(buildAt.Footings)
    expect(states[11].rooms[0].built).toBeGreaterThan(buildAt.Structure)
    expect(states[11].rooms[0].built).toBeLessThan(1)
    expect(states[20].rooms.every(room=>room.built===1)).toBe(true)
    expect(states[59].removal).toBeGreaterThanOrEqual(.75)
  })
  it('keeps the sparse plan clear of construction for exactly twelve frames in every cabin',()=>{
    for(const d of docs){
      const plan=lifePlan(placements.get(d)!,.8,.4,'mixed')
      for(let i=0;i<12;i++){
        const {time,overlay}=columnFrame(plan,i/60,'sparse')
        expect(overlay).toBe(true)
        expect(stateAt(plan,time).rooms.every(r=>r.built===0)).toBe(true)
      }
      const start=columnFrame(plan,12/60,'sparse')
      expect(start.overlay).toBe(false)
      expect(stateAt(plan,start.time).rooms[0].built).toBeGreaterThanOrEqual(buildAt.Footings)
      expect(stateAt(plan,columnFrame(plan,.5,'sparse').time).rooms.every(r=>r.built===1)).toBe(true)
      expect(stateAt(plan,columnFrame(plan,59/60,'sparse').time).removal).toBeGreaterThanOrEqual(.75)
    }
  })
  it('keeps the color and cover finishes on the same clean cut',()=>{
    expect(columnPreset('cycle')).toEqual({cut:'clean',finish:'color'})
    expect(columnPreset('color')).toEqual(columnPreset('cycle'))
    expect(columnPreset('cover')).toEqual({cut:'clean',finish:'cover'})
    expect(columnPreset('clean')).toEqual({cut:'clean',finish:'clean'})
  })
  it('runs straight through collapse and ends on two cleared frames in all 24 cabins',()=>{
    const cabins=docs.slice(0,cleanCabins)
    expect(new Set(cabins).size).toBe(24)
    const n=60*columnSeconds.clean
    expect(n).toBe(92)
    for(const cabin of cabins){
      const plan=lifePlan(placements.get(cabin)!,.8,.4,'mixed')
      const frames=Array.from({length:n},(_,i)=>columnFrame(plan,i/60,'clean'))
      expect(frames.some(f=>f.overlay)).toBe(false)
      const at=(i:number)=>stateAt(plan,frames[i].time)
      // Keep all 90 original samples, including the fall and the last footings.
      frames.slice(0,90).forEach((frame,i)=>{
        const source=i<60?i:60+2*(i-60)
        expect(frame.time).toBeCloseTo(columnFrame(plan,source/120).time,9)
      })
      expect(at(0).rooms[0].built).toBeGreaterThanOrEqual(buildAt.Footings)
      expect(at(11).rooms[0].built).toBeGreaterThan(at(0).rooms[0].built)
      expect(at(60).rooms.every(r=>r.built===1)).toBe(true)
      expect([87,88,89,90,91].map(i=>at(i).removal)).toEqual([.5,.625,.75,1,1])
    }
  })
  it('plays each Zenith step once, with 75 unchanged frames at full build',()=>{
    const n=columnSeconds.zenith*60
    const steps=Object.values(buildAt)
    for(const d of docs.slice(0,cleanCabins)){
      const plan=lifePlan(placements.get(d)!,.8,.4,'mixed',true)
      const frames=Array.from({length:n},(_,i)=>columnFrame(plan,i/60,'zenith'))
      expect(frames.some(f=>f.overlay)).toBe(false)
      const times=frames.map(f=>f.time)
      const stages=times.filter(t=>t<plan.buildSeconds)
      expect(stages.length).toBe(steps.length-1)
      stages.forEach((t,i)=>{
        const state=stateAt(plan,t)
        expect(state.rooms.every(r=>r.built>=steps[i]&&r.built<steps[i+1])).toBe(true)
      })
      const peak=times.filter(t=>t===plan.buildSeconds)
      expect(peak).toHaveLength(75)
      expect(stateAt(plan,peak[0]).rooms.every(r=>r.built===1&&!r.decay&&!r.step)).toBe(true)
      const down=times.filter(t=>t>plan.buildSeconds)
      expect(down.every((t,i)=>!i||t>down[i-1])).toBe(true)
      const states=down.map(t=>stateAt(plan,t))
      const beats=[...plan.beats,...plan.slips.map(s=>s[0])]
      const hits=beats.map(beat=>states.findIndex(s=>s.rooms[0].decay>=beat))
      expect(hits).not.toContain(-1)
      expect(new Set(hits).size).toBe(beats.length)
      expect(states.filter(s=>s.removal).map(s=>s.removal)).toEqual([.125,.25,.375,.5,.625,.75,.875,1])
    }
  })
  it('keeps support envelopes tied to the actual room on the three-view sheet',()=>{
    for(const id of coverOrder){
      const b=generate(restored(placements.get(library[id])!),true,true)
      expect(b.space.supports.length).toBeGreaterThan(0)
      for(const {foot,head,id} of b.space.supports){
        expect(b.layout.frames.has(id)).toBe(true)
        expect(foot).toHaveLength(4)
        expect(head).toHaveLength(4)
        expect([...foot,...head].flat().every(Number.isFinite)).toBe(true)
      }
    }
  })
  it('plants one oak and two or three pines per sparse row',()=>{
    for(let row=0;row<3;row++){
      const trees=columnGrove(row,reference.seed+row,'sparse')
      expect(trees.filter(t=>t.name.startsWith('Broadleaf'))).toHaveLength(1)
      expect([3,4]).toContain(trees.length)
    }
  })
  it('hides a pine at the triangle house stairs and restores the same pine on an open lot',()=>{
    const ref={...reference,seed:reference.seed+1}
    const grove=columnGrove(1,ref.seed)
    const field=siteField(ref,ref,false,true,grove)
    const house=(name:string)=>generate(restored(placements.get(docs.find(d=>d.name===name)!)!),true,true)
    const hatch=house('The breakfast hatch'),triangle=house('Triangle house')
    const open=field.sample(hatch,0)
    expect(field.forest).toBeUndefined()
    expect(open.treeMask[0]).toBe(true)
    const conflict=field.sample(triangle,0)
    expect(conflict.treeMask[0]).toBe(false)
    expect(field.sample(triangle,0,1,1,1).treeMask).toEqual(conflict.treeMask)
    const again=field.sample(hatch,0)
    expect(again.treeMask).toEqual(open.treeMask)
    expect(again.garden.trees).toBe(open.garden.trees)
  })
})
