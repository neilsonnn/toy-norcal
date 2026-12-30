import {describe,expect,it} from 'vitest'
import {generate} from '../src/model/generate'
import {filmOrder,library} from '../src/model/library'
import {lifePlan,present,restored,schedule,stateAt,timing} from '../src/model/lifetime'
import {makeStudy,studies} from '../src/model/housePairs'
import {sharedSite} from '../src/model/sharedSite'

describe('Furnishings through the timelapse',()=>{
  const homes=filmOrder.map(i=>library[i])
  const {placements}=sharedSite(homes)
  it('keeps the outdoor bench and leaves indoor furniture off the porch throughout each morph',()=>{
    for(const [id,porch] of [[14,'b'],[15,'c']] as const){
      const loop=makeStudy(studies.findIndex(g=>g.ids[0]===id),n=>restored(placements.get(library[n-1])!))
      for(let frame=0;frame<=12;frame++){
        const b=generate(loop.sample(loop.seconds*frame/12),true)
        const props=b.space.volumes.filter(v=>v.id===porch&&v.kind==='prop').map(v=>v.key)
        expect(props).not.toContain('bookcase')
        expect(props).not.toContain('bunk')
        if(id===14)expect(props).toContain('bench')
      }
    }
  })
  for(const home of homes)it(home.name+' has a stove that survives in the wreckage',()=>{
    const placed=placements.get(home)!
    const b=generate(restored(placed),true)
    const room=b.interior!
    expect(b.layout.frames.has(room.id)).toBe(true)
    expect(room.hearth!.p.every(Number.isFinite)).toBe(true)
    const plan=lifePlan(placed,timing.buildSeconds,timing.clearSeconds,'mixed')
    const pieces=schedule(b.solid,b,plan,false)
    const furnished=[...b.solid.furnishings].map(i=>pieces[i])
    expect(b.solid.embers.size).toBeGreaterThan(0)
    expect([...b.solid.embers].every(i=>b.solid.furnishings.has(i))).toBe(true)
    const held=stateAt(plan,plan.buildSeconds+.05)
    expect(furnished.every(p=>present(p,held.rooms[p.room]))).toBe(true)
    const visible=(time:number)=>{
      const state=stateAt(plan,time)
      return furnished.filter(p=>state.removal<p.clearAt&&present(p,state.rooms[p.room]))
    }
    expect(visible(0)).toHaveLength(0)
    const wreck=visible(plan.clearAt+.5*plan.clearSeconds)
    expect(wreck.length).toBeGreaterThan(furnished.length*.6)
    expect([...b.solid.embers].every(i=>wreck.includes(pieces[i]))).toBe(true)
    expect(visible(plan.clearAt+.75*plan.clearSeconds)).toHaveLength(0)
    for(const [start,end] of b.solid.rigid){
      const first=pieces[start]
      if(!pieces.slice(start,end).every(p=>p.fallAt===first.fallAt&&p.lost===first.lost))
        throw Error('Split rigid item in '+home.name)
    }
  })
})
