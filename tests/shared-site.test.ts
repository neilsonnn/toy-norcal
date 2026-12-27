import {describe,expect,it} from 'vitest'
import {walks} from '../src/model/access'
import {generate} from '../src/model/generate'
import {resolve} from '../src/model/layout'
import {authored,library} from '../src/model/library'
import {restored} from '../src/model/lifetime'
import {sharedSite} from '../src/model/sharedSite'
import {hill} from '../src/model/studies'

describe('One site',()=>{
  it('centers all rooms together on the new grade and preserves joins, seeds and source documents',()=>{
    const designs=[...library,hill,authored[0]]
    const snapshot=structuredClone(designs)
    const {placements,reference}=sharedSite(designs)
    expect(placements.size).toBe(designs.length)
    expect(walks(resolve(reference))).toEqual([])
    for(const doc of designs){
      const placed=placements.get(doc)!
      expect(placed).not.toBe(doc)
      expect(placed.seed).toBe(doc.seed)
      expect(placed.lot).toEqual(reference.lot)
      const before=resolve(doc),after=resolve(placed)
      expect(after.box.center[0]).toBeCloseTo(0,8)
      expect(after.box.center[2]).toBeCloseTo(0,8)
      for(const f of after.active){
        const source=before.frames.get(f.region.id)!
        for(const [i,p] of f.base.entries())for(let k=0;k<3;k++)
          expect(p[k]-after.box.center[k]).toBeCloseTo(source.base[i][k]-before.box.center[k],8)
      }
    }
    expect(designs).toEqual(snapshot)
  })

  it('keeps the planting reference fixed independently of the selection and supports a custom clearing',()=>{
    const settings={width:6,depth:5,grade:2,seed:473}
    const {reference,bounds}=sharedSite([],settings)
    expect(bounds.length).toBeGreaterThan(0)
    expect(sharedSite(library,settings).reference).toEqual(reference)
    expect(reference.seed).toBe(473)
    expect(reference.lot.grade).toBe(2)
    expect(resolve(reference).box.size).toEqual([6,0,5])
  })

  it('frames the library and custom model at one scale, including tall roofs and the stair runs',()=>{
    const {bounds,placements}=sharedSite([...library,hill])
    const directions=[[1,0,0],[0,1,0],[0,0,1],[.809,0,-.588],[-.267,.891,-.367]]
    const measure=(a:Float32Array,[x,y,z]:number[])=>{
      let lo=Infinity,hi=-Infinity
      for(let i=0;i<a.length;i+=3){
        const n=x*a[i]+y*a[i+1]+z*a[i+2]
        lo=Math.min(lo,n); hi=Math.max(hi,n)
      }
      return [lo,hi]
    }
    for(const placed of placements.values()){
      const b=generate(restored(placed),true)
      for(const direction of directions){
        const [min,max]=measure(bounds,direction)
        for(const batch of [b.solid,b.panes]){
          const [lo,hi]=measure(batch.position,direction)
          expect(lo,placed.name).toBeGreaterThanOrEqual(min)
          expect(hi,placed.name).toBeLessThanOrEqual(max)
        }
      }
    }
  })
})
