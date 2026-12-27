import { it, expect } from 'vitest'
import { append, attach, update } from '../src/model/compose'
import { authored, library } from '../src/model/library'
import { resolve, validPath } from '../src/model/layout'
import { readDesign } from '../src/model/recipe'
import { translatePlan, rotatePlan, reshape, bendPlan } from '../src/model/pose'

it('moves and turns in plan without disturbing a tilted parent',()=>{
  const d=update(authored[0],'a',{pitch:27,roll:-18,turn:-87.6})
  const a=resolve(d)
  const first=a.frames.get('b')!.toWorld([0,0,0])
  const moved=translatePlan(d,a,'b',2.4,1.1)
  const b=resolve(moved)
  const next=b.frames.get('b')!.toWorld([0,0,0])
  expect(next[0]-first[0]).toBeCloseTo(2.4,1)
  expect(next[2]-first[2]).toBeCloseTo(1.1,1)
  for(const angle of [-180,-95,21,88,170,358]) {
    const spun=rotatePlan(moved,b,'b',angle)
    expect(spun.parts[0]).toEqual(d.parts[0])
    const p=resolve(spun).frames.get('b')!.toWorld([0,0,0])
    expect(Math.hypot(p[0]-next[0],p[2]-next[2])).toBeLessThan(0.009)
    readDesign(spun)
  }
})
it('cannot park the last root under a hidden branch',()=>{
  const d=append(authored[0],'a','Cabin','free')
  const id=d.parts.at(-1)!.id
  const hidden=update(d,id,{hidden:true})
  expect(attach(hidden,'a',id,'above')).toBe(hidden)
  expect(()=>readDesign(update(hidden,'a',{hidden:true}))).toThrow()
})
it('turns a wall into a projecting corner, preserving the rest of the floor',()=>{
  const d=library[0]
  for(const id of ['a','b']){
    const original=resolve(d),f=original.frames.get(id)!
    const next=readDesign(reshape(d,original,id,0))
    const newer=resolve(next),b=newer.frames.get(id)!
    expect(b.region.plan).toBe('custom')
    expect(b.path).toHaveLength(5)
    expect(validPath(b.path)).toBe(true)
    for(let j=0;j<f.path.length;j++){
      const old=f.base[j],cur=b.base[j?j+1:0]
      expect(Math.hypot(old[0]-cur[0],old[2]-cur[2])).toBeLessThan(0.008)
    }
    const pull=readDesign(bendPlan(next,newer,id,1,0.07,0.24))
    const pulled=resolve(pull)
    expect(validPath(pulled.frames.get(id)!.path)).toBe(true)
    const restored=reshape(pull,pulled,id,1,true)
    const path=resolve(readDesign(restored)).frames.get(id)!.path
    expect(path.length).toBe(f.path.length)
    path.forEach((p,i)=>p.forEach((x,j)=>expect(x).toBeCloseTo(f.path[i][j])))
  }
})
it('rejects a bow-tie or a missing custom outline on import',()=>{
  const doc=library[0]
  for(const corners of [[],[[-0.5,0.5],[0.5,-0.5],[0.5,0.5],[-0.5,-0.5]]] as [number,number][][])
    expect(()=>readDesign(update(doc,'a',{plan:'custom',corners}))).toThrow()
})
