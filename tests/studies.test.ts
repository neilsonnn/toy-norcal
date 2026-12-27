import {describe,it,expect} from 'vitest'
import {generate} from '../src/model/generate'
import {channels,editRooms} from '../src/model/rooms'
import {readDesign} from '../src/model/recipe'
import {liveDesign,progress,silhouette,studies} from '../src/model/studies'
import {translatePlan} from '../src/model/pose'
import {resolve} from '../src/model/layout'

describe('Live cabin studies',()=>{
  it('reverses along the same straight path at the two end poses',()=>{
    expect([0,.25,.5,.75,1,1.25,1.5,1.75,2].map(progress)).toEqual([0,.25,.5,.75,1,.75,.5,.25,0])
  })
  for(const s of studies){
    it(s.label+' resolves three distinct stops, including all independent sections',()=>{
      expect(new Set(s.names).size).toBe(3)
      const first=s.frames[0]
      for(const [index,frame] of s.frames.entries()){
        expect(liveDesign(s.slot,first,index/2)).toEqual(frame)
        expect(frame.parts.every(p=>!p.parent&&p.dock==='free')).toBe(true)
        expect(frame.parts.map(p=>p.id)).toEqual(first.parts.map(p=>p.id))
        expect(frame.lot).toEqual(first.lot)
        expect(frame.seed).toBe(first.seed)
        if(index>0)expect(frame.parts).not.toEqual(s.frames[index-1].parts)
      }
      for(const leg of [0,1]){
        const a=s.frames[leg],b=s.frames[leg+1]
        const mid=silhouette(s,(leg+.5)/2)
        for(const [i,part] of mid.parts.entries())for(const k of channels){
          expect(part[k]).toBeCloseTo((a.parts[i][k]+b.parts[i][k])/2,8)
        }
      }
    })
    it(s.label+' generates connected, glazed poses across the two linear runs',()=>{
      const first=generate(s.frames[0])
      for(let i=0;i<=24;i++){
        const d=readDesign(liveDesign(s.slot,s.frames[0],i/24))
        const b=generate(d)
        expect(b.layout.active.length).toBe(first.layout.active.length)
        expect(b.layout.active.some(f=>f.entry?.active)).toBe(true)
        expect(b.space.volumes.filter(v=>v.kind==='passage').length).toEqual(first.space.volumes.filter(v=>v.kind==='passage').length)
        expect(b.solid.position.every(Number.isFinite)).toBe(true)
        expect(b.panes.count).toBeGreaterThan(0)
      }
    })
    it(s.label+' only edits the selected section on a floor drag',()=>{
      const first=s.frames[0],active=silhouette(s,.39)
      const edit=translatePlan(active,resolve(active),first.parts[0].id,2,.3)
      const saved=editRooms(first,active,edit)
      const visible=liveDesign(s.slot,saved,.73)
      expect(visible.parts[0].x).toBe(edit.parts[0].x)
      expect(visible.parts.slice(1)).toEqual(silhouette(s,.73).parts.slice(1))
    })
  }
})
