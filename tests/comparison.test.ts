import {expect,it} from 'vitest'
import {BufferAttribute,BufferGeometry,Mesh} from 'three/webgpu'
import {stageIndex} from '../src/model/assembly'
import {generate} from '../src/model/generate'
import {library,filmOrder} from '../src/model/library'
import {lifePlan,restored,schedule,stateAt,timing} from '../src/model/lifetime'
import {sharedSite} from '../src/model/sharedSite'
import {agingMesh} from '../src/view/lifetime'

it('keeps exposed framing in sync with the complete house through build and clearance',()=>{
  const site=sharedSite(library)
  for(const id of filmOrder.slice(0,10)){
    const doc=site.placements.get(library[id])!
    const plan=lifePlan(doc,timing.buildSeconds,timing.clearSeconds,'mixed')
    const b=generate(restored(doc),true,true)
    const batch=b.solid,pieces=schedule(batch,b,plan,false)
    function view(frameOnly:boolean){
      const g=new BufferGeometry().setIndex(new BufferAttribute(stageIndex(batch).index,1))
      const apply=agingMesh(new Mesh(g),batch,b,plan,false,frameOnly)
      return (time:number)=>{
        apply(stateAt(plan,time))
        return new Set(g.index!.array.subarray(0,g.drawRange.count))
      }
    }
    const full=view(false),frame=view(true)
    for(const t of [0,plan.buildSeconds*.53,plan.buildSeconds+.05,plan.clearAt,plan.clearAt+plan.clearSeconds*.625,plan.duration]){
      const visible=full(t),bare=frame(t)
      if(t===plan.buildSeconds+.05){
        expect(bare.size).toBeGreaterThan(0)
        expect(bare.size).toBeLessThan(visible.size)
      }
      expect(pieces.some(({start})=>bare.has(start)&&!visible.has(start))).toBe(false)
      expect([...batch.rafters].every(i=>bare.has(pieces[i].start)===visible.has(pieces[i].start))).toBe(true)
      expect([...batch.furnishings].some(i=>bare.has(pieces[i].start))).toBe(false)
    }
  }
},20000)
