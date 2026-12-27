import { describe, expect, it } from 'vitest'
import { library } from '../src/model/library'
import { generate } from '../src/model/generate'
import { clearing } from '../src/model/clearing'
import { append, attach, compose, removePart, variation } from '../src/model/compose'
import { familyNames, readDesign, section, templates, type Design } from '../src/model/recipe'
import { clip, dot, rect, sub, subtract } from '../src/model/math'
import { edges, resolve } from '../src/model/layout'

function validate(design:Design) {
  const d=readDesign(JSON.parse(JSON.stringify(design)))
  const b=generate(d)
  expect(b.triangles).toBeGreaterThan(70)
  for(const batch of [b.solid,b.panes]){
    expect(batch.count%3).toBe(0)
    expect(batch.ranges.reduce((n,s)=>n+s.count,0)).toBe(batch.count)
    for(const a of [batch.normal,batch.position,batch.surface]){
      expect(a.length).toBe(batch.count*3)
      expect(a.every(Number.isFinite)).toBe(true)
    }
  }
  for(const f of b.layout.active) {
    for(const [x,y,z] of f.base)expect(y-b.layout.ground(x,z)).toBeGreaterThan(0.2099)
  }
  const yard=clearing(d,b.layout)
  expect(yard.trees.length).toBe(d.lot.trees)
  for(const tree of yard.trees)expect(tree.y).toBeCloseTo(b.layout.ground(tree.x,tree.z)-0.06)
  return b
}
describe('Field collection',()=>{
  it('has 50 distinct, named graphs',()=>{
    expect(library.length).toBe(50)
    expect(new Set(library.map(d=>d.name)).size).toBe(50)
    expect(new Set(library.map(d=>JSON.stringify(d.parts))).size).toBe(50)
  })
  for(const item of library)it(item.name,()=>{validate(item)})
  it('is deterministic down to the final vertex and decoration',()=>{
    const a=generate(library[0]),b=generate(library[0])
    expect(a.solid.position.every((p,i)=>p===b.solid.position[i])).toBe(true)
    expect(a.panes.normal.every((p,i)=>p===b.panes.normal[i])).toBe(true)
    expect(a.rocks).toEqual(b.rocks)
  })
  it('rejects broken, cyclic and unbounded inputs',()=>{
    const d=library[1],d2=structuredClone(d)
    d2.parts[0].dock='left';d2.parts[0].parent='b'
    d2.parts[1].dock='right';d2.parts[1].parent='a'
    expect(()=>readDesign(d2)).toThrow()
    for(const key of ['floors','span','skylights','panes'])expect(()=>readDesign({...d,parts:[{...d.parts[0],[key]:1e9}]})).toThrow()
  })
  it('pins a connected wing to the parent on width changes',()=>{
    const d=append({...library[5],parts:[section('a','Cabin')]},'a','Side room','right')
    const first=resolve(d), second=resolve({...d,parts:d.parts.map(p=>p.id==='a'?{...p,span:p.span+2}:p)})
    const a=first.active[1],b=second.active[1]
    expect(b.toWorld([0,0,0])[0]-a.toWorld([0,0,0])[0]).toBeCloseTo(1)
    expect(attach(d,'a',a.region.id,'above')).toBe(d)
    const child=removePart(d,'a').parts[0]
    expect(child.parent).toBeNull()
    expect(child.dock).toBe('free')
  })
  it('cuts a real hole in the wall stock',()=>{
    const fragments=subtract(rect(0,2,0,2),rect(0.5,1.5,0.5,1.5))
    const area=fragments.reduce((s,p)=>s+p.reduce((a,[x,y],i)=>a+(x*p[(i+1)%p.length][1]-y*p[(i+1)%p.length][0])/2,0),0)
    expect(area).toBeCloseTo(3)
  })
  it('covers all authoring templates',()=>{
    for(const name of templates)validate(append(library[5],'a',name,'right'))
  })
  for(const family of familyNames) it('can generate and mutate '+family,()=>{
    for(let i=0;i<6;i++){
      const d=compose(family,i+1,i/6,i+300)
      expect(d.parts.length).toBe(i+1)
      validate(d)
      validate(variation(d,i+11))
    }
  })
})
