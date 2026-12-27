import {describe,it,expect} from 'vitest'
import {generate,type Building} from '../src/model/generate'
import {section,lot,readDesign,type Region} from '../src/model/recipe'
import {library} from '../src/model/library'
import {threeRooms,movingRooms,editRooms,originalRooms} from '../src/model/rooms'
import {update} from '../src/model/compose'
import {bounds,type P} from '../src/model/math'
import {cell,skin,subtractStock} from '../src/model/convex'
import {walks} from '../src/model/access'
import type {Stage} from '../src/model/joinery'

const build=(...parts:Region[])=>generate({...library[0],parts,lot:{...lot,grade:0}})
function box(a:P,b:P){
  const result:P[]=[]
  for(const x of [a[0],b[0]])for(const y of [a[1],b[1]])for(const z of [a[2],b[2]])result.push([x,y,z])
  return result
}
function points(b:Building,id:string,stage:Stage){
  const pts:P[]=[],v=b.solid.position
  for(const r of b.solid.ranges)if(r.id===id&&r.stage===stage)
    for(let i=r.start;i<r.start+r.count;i++)pts.push([v[i*3],v[i*3+1],v[i*3+2]])
  return pts
}
const plain={y:0.5,door:'none',window:'none',wall:2.45,span:4,depth:4,roof:'flat',room:'empty'} as const
const a=section('a','Cabin',plain)
const side=section('b','Side room',{...plain,parent:'a',dock:'right',span:2,depth:2,y:0})
describe('Shared room solids',()=>{
  it('leaves capped ends where the join bisects a board',()=>{
    const wood=box([-2,-.2,-.2],[2,.2,.2])
    const room=cell(box([-.51,-1,-1],[.51,1,1]))!
    const parts=subtractStock(skin(wood),bounds(wood),[room])
    expect(parts).toHaveLength(2)
    for(const part of parts){
      const cap=part.find(face=>face.length>=4&&face.every(p=>Math.abs(Math.abs(p[0])-.51)<1e-5))
      expect(cap).toBeTruthy()
    }
  })
  it('removes the enclosed wing wall and retains a single closed partition',()=>{
    const b=build(a,{...side,passage:'closed'})
    const shared=([x,y,z]:P)=>Math.abs(x-1.86)<.12&&Math.abs(z)<.9&&y>1&&y<2.6
    expect(points(b,'b','Cladding').some(shared)).toBe(false)
    expect(points(b,'a','Cladding').some(([x,,z])=>x>1.95&&Math.abs(z)<1)).toBe(true)
    expect(b.space.volumes.some(v=>v.kind==='passage')).toBe(false)
  })
  it('gives a common floor and flush roof to one owner, independent of world attitude',()=>{
    for(const turn of [0,31,-123]){
      const b=build({...a,turn,pitch:4,roll:2},{...side,x:-.48})
      const local=b.layout.frames.get('a')!.toLocal
      for(const stage of ['Floors','Roof'] as const){
        const coords=points(b,'b',stage).map(local)
        expect(coords.length).toBeGreaterThan(50)
        expect(bounds(coords).min[0],stage).toBeGreaterThanOrEqual(1.9999)
      }
    }
  })
  it('cuts the actual sloping join without punching a shadow of a remote upper room',()=>{
    const main={...a,roof:'gable' as const,rise:1.37,cover:'boards' as const}
    const remote={...side,dock:'above' as const,y:3}
    expect(points(build(main,remote),'a','Roof')).toEqual(points(build(main),'a','Roof'))
    const b=build(main,{...remote,y:0})
    expect(points(b,'a','Roof').some(([x,,z])=>Math.abs(x)<.98&&Math.abs(z)<.98)).toBe(false)
    expect(points(b,'a','Roof').some(([x])=>Math.abs(x)>1.9)).toBe(true)
  })
  it('moves the entry, the opening and the path together when a room covers the old door',()=>{
    const b=build({...a,door:'plank',span:6,jamb:0},{...side,dock:'front',span:1.4})
    const f=b.layout.frames.get('a')!,d=f.entry!
    expect(d.active).toBe(true)
    const offset=d.center-d.edge.len/2
    expect(Math.abs(offset)).toBeGreaterThan(1.2)
    expect(walks(b.layout)[0].x).toBeCloseTo(offset)
    expect(b.space.volumes.find(v=>v.kind==='door')!.points.every(p=>Math.abs(p[0])>.7)).toBe(true)
  })
  it('always produces editable three-room samples with valid draw ranges and connected rooms',()=>{
    for(let i=0;i<=36;i++){
      const g=generate(readDesign(threeRooms(i/36).design))
      expect(g.space.volumes.filter(v=>v.kind==='passage')).toHaveLength(4)
      for(const batch of [g.solid,g.panes]){
        expect(batch.position.every(Number.isFinite)).toBe(true)
        expect(batch.ends.at(-1)).toBe(batch.count)
        expect(batch.ranges.reduce((sum,r)=>sum+r.count,0)).toBe(batch.count)
      }
    }
  })
})
it('keeps the specified entries and hanging fixtures across the collection',()=>{
  for(const design of library){
    const house=generate(design)
    for(const f of house.layout.active){
      if(f.region.door!=='none')expect(f.entry?.active,design.name).toBe(true)
      if(f.region.fitting!=='none'){
        const fitted=house.space.volumes.some(v=>v.kind==='prop'&&v.id===f.region.id&&v.key===f.region.fitting)
        expect(fitted,design.name).toBe(true)
      }
    }
  }
})
it('holds a manual edit in the live inspector without pinning the rest of the moving house',()=>{
  const moving=movingRooms(originalRooms,.17)
  const edit=update(moving,'r',{wall:4.12})
  const saved=editRooms(originalRooms,moving,edit)
  expect(saved.parts[0]).toEqual(originalRooms.parts[0])
  expect(saved.parts[2]).toEqual({...originalRooms.parts[2],wall:4.12})
  expect(saved.lot).toEqual(originalRooms.lot)
  const resumed=movingRooms(readDesign(JSON.parse(JSON.stringify(saved))),.5)
  expect(resumed.parts[2].wall).toBe(4.12)
  expect(resumed.parts[2].z).toBe(threeRooms(.5).design.parts[2].z)
  expect(originalRooms.parts[2].wall).toBeCloseTo(2.03)
})
