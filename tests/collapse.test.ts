import {describe,expect,it} from 'vitest'
import {BufferAttribute,BufferGeometry,Mesh} from 'three/webgpu'
import {stageIndex} from '../src/model/assembly'
import {generate} from '../src/model/generate'
import {library} from '../src/model/library'
import {lifePlan,present,restored,schedule,stateAt} from '../src/model/lifetime'
import {agingMesh} from '../src/view/lifetime'

describe('Timber collapse',()=>{
  it('can replay the original four failures and two new ones, keep the frame or collapse every house',()=>{
    const original:number[]=[]
    for(const [i,d] of library.entries()){
      if(lifePlan(d,.8,.4,'original').collapse)original.push(i+1)
      expect(lifePlan(d).collapse).toBe(false)
      for(const mode of ['off','all'] as const){
        const plan=lifePlan(d,.8,.4,mode)
        for(const t of [plan.buildSeconds,plan.clearAt-.2,plan.clearAt,plan.duration]){
          const state=stateAt(plan,t)
          expect(state.rooms.every(r=>r.collapse===(mode==='all'&&r.decay>=.96)),d.name).toBe(true)
        }
      }
    }
    expect(original).toEqual([2,10,28,38,53,57])
  })

  it('mixes failed posts, full rubble and intact frames across the collection',()=>{
    let partial=0,full=0,intact=0
    for(const d of library){
      const plan=lifePlan(d,.8,.4,'mixed')
      const b=generate(restored(d),true),batch=b.solid
      const pieces=schedule(batch,b,plan,false)
      const final=stateAt(plan,plan.clearAt)
      if(plan.collapse){full++;continue}
      if(!plan.rooms.some(r=>r.fall)){intact++;continue}
      const supports=pieces.filter((p,i)=>p.lost>1&&(batch.piles.has(i)||batch.uprights.has(i)))
      const down=supports.filter(p=>final.rooms[p.room].step>=p.fallAt)
      expect(down.length,d.name).toBeGreaterThan(0)
      expect(down.length,d.name).toBeLessThan(supports.length)
      expect(down.every(p=>p.clearAt<=.375)).toBe(true)
      expect(final.rooms.some(r=>r.collapse)).toBe(false)
      partial++
    }
    expect(partial).toBeGreaterThan(library.length*.7)
    expect(full).toBeGreaterThan(0)
    expect(full).toBeLessThan(library.length*.2)
    expect(intact).toBeGreaterThan(0)
  })

  it('drops one corner and then the adjoining floor, wall and roof before the far side',()=>{
    const d=library[1],plan=lifePlan(d,.8,.4,'all')
    const b=generate(restored(d),true),batch=b.solid
    const pieces=schedule(batch,b,plan,false)
    const main=plan.rooms[0]
    const step=(s:number)=>Array.from({length:201},(_,i)=>stateAt(plan,main.end+i/200/main.speed).rooms[0]).find(r=>r.step===s)!
    const first=step(1)
    const weak=main.fall!.bands.indexOf(0),far=main.fall!.bands.indexOf(3)
    expect(first.corners[weak].drop).toBeGreaterThan(first.corners[far].drop+.1)
    const levels=['Footings','Floors','Structure','Roof'].map(stage=>
      pieces.filter(p=>p.room===0&&p.stage===stage&&p.lost>.8).map(p=>p.fallAt))
    expect(Math.min(...levels[0])).toBeLessThan(Math.max(...levels[1]))
    expect(Math.min(...levels[1])).toBeLessThan(Math.max(...levels[1]))
    expect(Math.min(...levels[1])).toBeLessThan(Math.max(...levels[3]))
    for(const level of levels)expect(level.length).toBeGreaterThan(0)
  })

  it.each([library[1],library[11],library[37],library[39],library[48]])('lays the actual timbers on the grade and rewinds $name',d=>{
    const plan=lifePlan(d,.8,.4,'all'),b=generate(restored(d),true),batch=b.solid
    const stock=schedule(batch,b,plan,false)
    const xyz=batch.position.slice(),normals=batch.normal.slice()
    const geometry=new BufferGeometry().setIndex(new BufferAttribute(stageIndex(batch).index,1))
    geometry.setAttribute('normal',new BufferAttribute(batch.normal,3))
    const mesh=new Mesh(geometry),apply=agingMesh(mesh,batch,b,plan)
    function seek(t:number){
      const state=stateAt(plan,t)
      apply(state)
      const index=geometry.index!.array.slice(0,geometry.drawRange.count)
      const position=geometry.attributes.position.array.slice()
      const normal=geometry.attributes.normal.array.slice()
      let top=-Infinity,base=Infinity
      for(const v of index){
        const i=3*v,h=position[i+1]-b.layout.ground(position[i],position[i+2])
        top=Math.max(top,h)
        base=Math.min(base,h)
      }
      return {state,index,position,normal,base,top}
    }
    const built=seek(plan.buildSeconds),fallen=seek(plan.clearAt)
    expect(fallen.index.length).toBeGreaterThan(0)
    expect(fallen.top).toBeLessThan(built.top)
    expect(fallen.top).toBeLessThan(.8)
    expect(fallen.base).toBeGreaterThanOrEqual(-1e-5)
    expect(fallen.index.some(v=>Math.abs(fallen.normal[3*v+1]-normals[3*v+1])>.25)).toBe(true)
    const sheets=stock.filter(p=>p.tarp||p.roofTarp)
    expect(sheets.every(p=>!present(p,fallen.state.rooms[p.room]))).toBe(true)
    const remaining=seek(plan.clearAt+.2).index.length
    expect(remaining).toBeGreaterThan(0)
    expect(remaining).toBeLessThan(fallen.index.length)
    expect(seek(plan.duration).index.length).toBe(0)
    expect(mesh.visible).toBe(false)

    // Hidden pieces can retain stale attributes. Compare only drawn vertices.
    for(const [t,prior] of [[plan.buildSeconds,built],[plan.clearAt,fallen]] as const){
      const replay=seek(t)
      expect(replay.index.length).toBe(prior.index.length)
      expect(replay.index.every((v,i)=>v===prior.index[i])).toBe(true)
      for(const attr of ['position','normal'] as const){
        expect(replay.index.every(v=>[0,1,2].every(k=>replay[attr][v*3+k]===prior[attr][v*3+k]))).toBe(true)
      }
    }
    expect(batch.position.every((value,i)=>value===xyz[i])).toBe(true)
    expect(batch.normal.every((value,i)=>value===normals[i])).toBe(true)
    geometry.dispose()
    if(!Array.isArray(mesh.material))mesh.material.dispose()
  })
})
