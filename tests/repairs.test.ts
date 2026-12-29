import {describe,expect,it} from 'vitest'
import {generate} from '../src/model/generate'
import {library} from '../src/model/library'
import {lifePlan,restored,schedule,stateAt,timing,weather} from '../src/model/lifetime'
import {planRepairs} from '../src/model/repairs'
import {BufferAttribute,BufferGeometry,Mesh} from 'three/webgpu'
import {stageIndex} from '../src/model/assembly'
import {agingMesh} from '../src/view/lifetime'

describe('Lived-in timber repairs',()=>{
  it('fits frequent solid patches to standing wood and finishes before abandonment',()=>{
    const kinds=new Set<string>()
    let jobs=0
    for(const d of library){
      const b=generate(restored(d),true),plan=lifePlan(d)
      const stock=schedule(b.solid,b,plan,false)
      const repairs=planRepairs(b.solid,stock,plan)
      jobs+=repairs.length
      expect(repairs.length).toBeLessThanOrEqual(16)
      expect(new Set(repairs.map(p=>p.source)).size).toBe(repairs.length)
      for(const {source,at,position,normal,surface} of repairs){
        const board=stock[source]
        kinds.add(board.stage)
        expect(at).toBeGreaterThan(0)
        expect(at).toBeLessThan(weather(timing.maintenance))
        expect(board.lost).toBeGreaterThan(at)
        expect(board.roofTarp||board.tarp||b.solid.flues.has(source)).toBe(false)
        expect(b.solid.surface[3*board.start+1]).toBe(0)
        expect(position).toHaveLength(108)
        expect(normal.length).toEqual(position.length)
        expect(surface.length).toEqual(position.length)
        expect(position.every(Number.isFinite)).toBe(true)
        const thickness=Math.hypot(...position.subarray(0,3).map((x,i)=>x-position[i+18+15]))
        expect(thickness).toBeGreaterThan(.03)
        expect(thickness).toBeLessThan(.08)
      }
    }
    expect(jobs).toBeGreaterThan(10*library.length)
    expect(kinds.has('Roof')&&kinds.has('Cladding')).toBe(true)
    expect(kinds.has('Footings')||kinds.has('Structure')).toBe(true)
  })

  it('adds offcuts over standing boards, then removes them together on failure',()=>{
    const d=library[5],b=generate(restored(d),true),plan=lifePlan(d)
    const batch=b.solid,stock=schedule(batch,b,plan,false),patches=planRepairs(batch,stock,plan)
    const mesh=new Mesh(new BufferGeometry().setIndex(new BufferAttribute(stageIndex(batch).index,1)))
    const apply=agingMesh(mesh,batch,b,plan)
    const visible=(time:number)=>{
      apply(stateAt(plan,time))
      return new Set(mesh.geometry.index!.array.subarray(0,mesh.geometry.drawRange.count))
    }
    const built=visible(plan.buildSeconds)
    const abandoned=visible(plan.duration)
    let start=batch.count
    expect(patches.length).toBeGreaterThan(0)
    for(const p of patches){
      const host=stock[p.source].start
      expect(built.has(start)).toBe(false)
      // Some of these patched boards now fail while others are still
      // getting repaired. Check each one just after it was nailed up.
      const room=plan.rooms[stock[p.source].room]
      const fitted=Array.from({length:101},(_,i)=>room.end+i/(100*room.speed))
        .find(t=>t>=plan.buildSeconds&&stateAt(plan,t).rooms[stock[p.source].room].decay>=p.at)!
      const occupied=visible(fitted)
      expect(occupied.has(host)&&occupied.has(start)).toBe(true)
      expect(abandoned.has(start)).toBe(abandoned.has(host))
      start+=p.position.length/3
    }
    expect(visible(plan.buildSeconds).size).toBe(built.size)
    mesh.geometry.dispose()
    if(!Array.isArray(mesh.material))mesh.material.dispose()
  })

  it('leaves the original boards in place and repeats the same repairs after a rewind',()=>{
    const d=library[0],b=generate(restored(d),true),plan=lifePlan(d)
    const stock=schedule(b.solid,b,plan,false)
    const original=b.solid.position.slice()
    const repairs=planRepairs(b.solid,stock,plan)
    expect(repairs.length).toBeGreaterThan(0)
    expect(planRepairs(b.solid,stock,plan)).toEqual(repairs)
    expect(b.solid.position.every((v,i)=>v===original[i])).toBe(true)
    expect(planRepairs(b.panes,schedule(b.panes,b,plan,true),plan)).toEqual([])
  })
})
