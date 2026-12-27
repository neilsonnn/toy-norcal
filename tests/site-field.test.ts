import {describe,it,expect} from 'vitest'
import {update} from '../src/model/compose'
import {resolve} from '../src/model/layout'
import {library} from '../src/model/library'
import {movingRooms,originalCoop as coop} from '../src/model/rooms'
import {occupancy,siteField} from '../src/model/siteField'
import {section} from '../src/model/recipe'
import {sharedSite} from '../src/model/sharedSite'

describe('anchored site',()=>{
  it('grows sparse ground cover in reversible steps without changing the trees',()=>{
    for(const d of library){
      const layout=resolve(d),site=occupancy(layout),field=siteField(d,d,false,true)
      const sample=(growth:number)=>field.sample(layout,d.lot.stones,1,growth)
      const start=sample(0),mid=sample(.5),end=sample(1)
      expect(end.garden.trees).toBe(start.garden.trees)
      expect(end.garden.plants).toBe(start.garden.plants)
      expect(mid.treeMask).toEqual(start.treeMask)
      expect(end.treeMask).toEqual(start.treeMask)
      const cover=end.garden.plants.filter((_,i)=>end.plantMask[i]&&!start.plantMask[i])
      expect(cover.length,d.name).toBeGreaterThan(45)
      const ferns=cover.filter(t=>t.name==='fern')
      expect(ferns.length).toBeGreaterThanOrEqual(2)
      expect(ferns.length).toBeLessThanOrEqual(4)
      expect(cover.some(t=>t.name==='grass'&&site.distance(t.x,t.z)<1)).toBe(true)
      expect(mid.plantMask.some((on,i)=>on&&!start.plantMask[i])).toBe(true)
      expect(end.plantMask.some((on,i)=>on&&!mid.plantMask[i])).toBe(true)
      expect(field.sample(layout,d.lot.stones,1,1,1).plantMask).toEqual(start.plantMask)
      expect(sample(.5).plantMask).toEqual(mid.plantMask)
      expect(sample(0).plantMask).toEqual(start.plantMask)
      expect(sample(0).changed).toBe(false)
    }
  })
  it('permanently removes only the roots claimed by each successive footprint',()=>{
    const {reference,placements}=sharedSite(library)
    const field=siteField(reference,reference,false,true)
    const layouts=Array.from(placements.values(),doc=>resolve(doc))
    const first=field.sample(layouts[0],0)
    const dates=first.sprouted.slice(),trees=structuredClone(first.garden.trees)
    expect(dates).toHaveLength(trees.length)
    expect(dates.some(t=>t<0)).toBe(true)
    expect(dates.some(t=>t>0)).toBe(true)
    const expected=first.treeMask.slice()
    for(const layout of [...layouts,layouts[0]]){
      const site=occupancy(layout)
      trees.forEach((t,i)=>{if(site.distance(t.x,t.z)<=.22)expected[i]=false})
      for(const [clearing,growth,removal] of [[0,0,0],[1,.5,0],[1,1,0],[1,1,.5],[1,1,1]]){
        const frame=field.sample(layout,0,clearing,growth,removal)
        expect(frame.treeMask).toEqual(expected)
        expect(frame.sprouted).toEqual(dates)
        expect(frame.garden.trees).toEqual(trees)
      }
    }
    expect(expected.some((on,i)=>!on&&first.treeMask[i])).toBe(true)
    expect(expected.some(Boolean)).toBe(true)
    const fresh=siteField(reference,reference,false,true)
    expect(fresh.sample(layouts[0],0).treeMask).toEqual(first.treeMask)
  })
  it('keeps timber offcuts grounded between clearance and the next build',()=>{
    const {reference,placements}=sharedSite(library.slice(0,2))
    const field=siteField(reference,reference,false,true)
    const [first,next]=Array.from(placements.values(),d=>resolve(d))
    const timber=field.timber!
    expect(timber.ends.length).toBeGreaterThan(0)
    expect(siteField(reference,reference,false).timber).toBeUndefined()
    const end=field.sample(first,5,1,1,1)
    const start=field.sample(next,5,1,0,0)
    expect(start.garden.stones).toEqual(end.garden.stones)
    expect(field.timber).toBe(timber)
    const xyz=timber.position
    for(let i=0;i<xyz.length;i+=3){
      const h=xyz[i+1]-next.ground(xyz[i],xyz[i+2])
      expect(h).toBeGreaterThan(-.03)
      expect(h).toBeLessThan(.15)
    }
  })
  it('keeps one bed of small pebbles through every shared build and clearance',()=>{
    const {reference,placements}=sharedSite(library)
    const field=siteField(reference,reference,false,true)
    const sample=(d:typeof reference)=>field.sample(resolve(d),reference.lot.stones).garden.stones
    const stones=sample(reference)
    expect(stones.length).toBeGreaterThan(0)
    expect(stones.every(s=>Math.max(...s.size)<=.28)).toBe(true)
    for(const doc of placements.values())expect(sample(doc)).toEqual(stones)
  })
  it('leaves ordinary bare lots empty and keeps dormant trees in their slots during initial clearing',()=>{
    const d={...coop,lot:{...coop.lot,ferns:0,trees:0}},layout=resolve(d)
    const normal=siteField(d,d,false).sample(layout,0,1,1)
    expect(normal.garden.trees).toHaveLength(0)
    expect(normal.garden.plants).toHaveLength(0)
    const field=siteField(d,d,false,true)
    const clearing=field.sample(layout,0,0)
    expect(clearing.plantMask.some(Boolean)).toBe(false)
    const wild=field.sample(layout,0,1,1)
    expect(wild.treeMask).toEqual(clearing.treeMask)
    expect(wild.plantMask.filter(Boolean).length).toBeGreaterThan(45)
  })
  it('retains every root while a house crosses and then vacates a tree',()=>{
    const field=siteField(coop,coop,true)
    const sample=(x:number,z:number)=>field.sample(resolve(update(coop,'a',{x,z})),coop.lot.stones)
    const start=sample(0,0)
    const i=start.treeMask.indexOf(true),root=start.garden.trees[i]
    const moved=sample(root.x,root.z)
    expect(moved.treeMask[i]).toBe(false)
    expect(moved.garden.trees).toEqual(start.garden.trees)
    expect(moved.garden.plants).toEqual(start.garden.plants)
    const clear=sample(-10,-10)
    expect(clear.treeMask.every(Boolean)).toBe(true)
    expect(start.treeMask.some(shown=>!shown)).toBe(true)
    const back=sample(0,0)
    expect(back.treeMask).toEqual(start.treeMask)
    expect(back.garden.trees).toEqual(start.garden.trees)
    expect(sample(0,0).changed).toBe(false)
  })
  it('switches individual world-space stones and never slides them away from a wall or step',()=>{
    const field=siteField(coop,coop,false)
    const known=new Map<string,string>()
    const counts=new Set<number>()
    for(let i=0;i<=32;i++){
      const plan=resolve(movingRooms(coop,i/32)),fieldAt=occupancy(plan)
      const {garden}=field.sample(plan,coop.lot.stones)
      counts.add(garden.stones.length)
      for(const stone of garden.stones){
        const [x,,z]=stone.p,w=stone.size[0]
        expect(fieldAt.distance(x,z)).toBeGreaterThanOrEqual(.045+.46*w)
        expect(fieldAt.distance(x,z)).toBeLessThan(2.51)
        expect(fieldAt.accessible(x,z,.69+.59*w)).toBe(true)
        const key=stone.type+'/'+stone.yaw
        if(known.has(key))expect(JSON.stringify(stone)).toBe(known.get(key))
        known.set(key,JSON.stringify(stone))
      }
    }
    expect(counts.size).toBeGreaterThan(1)
    expect(field.sample(resolve(coop),0).garden.stones).toHaveLength(0)
  })
  it('leaves the gap between separated rooms empty in the occupancy field',()=>{
    const a=section('a','Cabin',{span:2,depth:2,x:-3,turn:17,skew:0,taper:0})
    const b={...a,id:'b',x:3,turn:-30}
    const field=occupancy(resolve({...coop,parts:[a,b]}))
    expect(field.distance(-3,0)).toBe(0)
    expect(field.distance(3,0)).toBe(0)
    expect(field.distance(0,0)).toBeGreaterThan(1.5)
  })
  it('only changes elevation when the ground tilts',()=>{
    const d=library[1],field=siteField(d,d,false)
    const a=field.sample(resolve(d),3).garden
    const slope=resolve({...d,lot:{...d.lot,grade:16}})
    const b=field.sample(slope,3).garden
    b.trees.forEach(({x,y,z,...t},i)=>{
      expect({...t,x,z,y:a.trees[i].y}).toEqual(a.trees[i])
      expect(y).toBeCloseTo(slope.ground(x,z)-.06)
    })
  })
})
