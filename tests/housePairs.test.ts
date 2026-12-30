import {expect,it} from 'vitest'
import {coverOrder,firstHero,library} from '../src/model/library'
import {generate} from '../src/model/generate'
import {sharedSite} from '../src/model/sharedSite'
import {restored} from '../src/model/lifetime'
import {siteField} from '../src/model/siteField'
import {pairs,makeStudy,studies,pairSeconds,batchGrove,studyOrder,favoriteCount,favoriteAt} from '../src/model/housePairs'
import {validPath} from '../src/model/math'

const site=sharedSite(library)
const house=(n:number)=>restored(site.placements.get(library[n-1])!)
const study=(id:number)=>makeStudy(studies.findIndex(g=>g.ids[0]===id),house)

it('includes the opening covers and leads with the original hero buildings',()=>{
  const included=new Set(pairs.flatMap(g=>g.ids))
  expect(new Set(studies.flatMap(g=>g.ids))).toEqual(new Set(library.map((_,i)=>i+1)))
  for(const i of coverOrder.slice(0,13))expect(included.has(i+1)).toBe(true)
  for(let i=firstHero;i<library.length;i++)expect(study(i+1).sample(0)).toEqual(house(i+1))
  expect(new Set(studies.map(g=>g.ids[0])).size).toBe(studies.length)
})

it('preserves the primary roof on the return trip and resolves every paired house',()=>{
  for(const [i,pair] of pairs.entries()){
    const loop=makeStudy(i,house)
    expect(loop.sample(loop.seconds)).toEqual(house(pair.ids[0]))
    const last=loop.sample(pairSeconds)
    expect(last.parts.length).toBe(house(pair.ids[1]).parts.length)
    for(const t of [.17,.41,.5,.66,.84,1]){
      const frame=loop.sample(t*pairSeconds)
      const back=loop.sample((2-t)*pairSeconds)
      expect(frame.parts[0].span).toBeCloseTo(back.parts[0].span,6)
      if(pair.ids[0]!==11)expect(frame.parts[0].roof).toBe(last.parts[0].roof)
      const b=generate(frame,true)
      expect(b.layout.active).toHaveLength(frame.parts.length)
      expect(b.layout.active.every(f=>validPath(f.path,.03,.0001))).toBe(true)
      expect(b.solid.count).toBeGreaterThan(0)
      expect(b.solid.position.every(Number.isFinite)).toBe(true)
      expect(b.panes.position.every(Number.isFinite)).toBe(true)
    }
  }
},20000)

it('slides the breakfast wings into the central monitor and closes a moving door',()=>{
  const loop=study(55)
  const start=loop.sample(0),middle=loop.sample(pairSeconds*.45)
  expect(middle.parts[1].x).toBeGreaterThan(start.parts[1].x)
  expect(middle.parts[2].x).toBeLessThan(start.parts[2].x)
  expect(loop.sample(pairSeconds).parts).toHaveLength(1)
  expect(loop.sample(pairSeconds*.5).parts[0].door).toBe('none')
})

it('clips the returning pitch, rafters and glazing at the taller wall',()=>{
  for(const id of [21,27,44]){
    const model=generate(house(id),true)
    const wing=model.space.rooms[1]
    const stop=wing.stops[0]
    expect(stop).toBeDefined()
    for(const mesh of [model.solid,model.panes]){
      let tested=0,inside=0
      for(const r of mesh.ranges)if(r.stage==='Roof'&&r.id===wing.frame.region.id){
        for(let i=r.start*3;i<(r.start+r.count)*3;i+=3){
          const p=mesh.position
          tested++
          if(stop.planes.every(({n,d})=>n[0]*p[i]+n[1]*p[i+1]+n[2]*p[i+2]<d-.001))inside++
        }
      }
      if(mesh===model.solid)expect(tested).toBeGreaterThan(100)
      expect(inside).toBe(0)
    }
  }
})

it('hinges the valley through a flat profile before becoming a gable',()=>{
  const loop=study(11)
  const a=house(11).parts[0],b=house(7).parts[0]
  const mid=pairSeconds*Math.acos(1-2*a.rise/(a.rise+b.rise))/Math.PI
  const valley=loop.sample(mid-.0001).parts[0],ridge=loop.sample(mid+.0001).parts[0]
  expect(valley.roof).toBe('butterfly')
  expect(ridge.roof).toBe('gable')
  expect(Math.max(valley.rise,ridge.rise)).toBeLessThan(.001)
})

it('plays only the nine favorites in order and keeps every study selectable',()=>{
  expect(studyOrder.slice(0,favoriteCount).map(i=>studies[i].ids)).toEqual([
    [7,8,45],[54,6],[34,17],[16,29],[15,49],[11,7],[14,52],[1,23],[10,19],
  ])
  expect([...studyOrder].sort((a,b)=>a-b)).toEqual(studies.map((_,i)=>i))
  const loops=studyOrder.map(i=>makeStudy(i,house))
  let total=0
  for(const [j,loop] of loops.slice(0,favoriteCount).entries()){
    total+=Math.round(60*loop.seconds)
    const next=favoriteAt(loops,j,loop.seconds+.007)
    expect(next.index).toBe((j+1)%favoriteCount)
    expect(next.time).toBeCloseTo(.007,8)
  }
  expect(total).toBe(2688)
  expect(favoriteAt(loops,5,loops[5].seconds+loops[6].seconds+.25).index).toBe(7)
})

it('keeps the same four trunks clear of every favorite as the houses slide',()=>{
  const field=siteField(site.reference,site.reference,false,false,batchGrove)
  for(const i of studyOrder.slice(0,favoriteCount)){
    const loop=makeStudy(i,house)
    for(let n=0;n<12;n++){
      const b=generate(loop.sample(n*loop.seconds/12),true)
      const {treeMask,garden}=field.sample(b,site.reference.lot.stones)
      expect(treeMask).toEqual([true,true,true,true])
      expect(garden.trees).toMatchObject(batchGrove)
    }
  }
},15000)
