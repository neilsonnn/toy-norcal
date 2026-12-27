import {expect,it} from 'vitest'
import {BufferAttribute,BufferGeometry,Mesh} from 'three/webgpu'
import {stageIndex} from '../src/model/assembly'
import {generate} from '../src/model/generate'
import {library} from '../src/model/library'
import {lifePlan,restored,schedule,stateAt} from '../src/model/lifetime'
import {sharedSite} from '../src/model/sharedSite'
import {agingMesh} from '../src/view/lifetime'

it('keeps visible floor and porch boards above sloping ground as supports fail and clear',()=>{
  const lots=[library[1],library[2],library[4],library[5],library[6],library[42],library[47],library[48]]
  let porch=false
  for(const d of [...lots,...sharedSite(lots).placements.values()]){
    const b=generate(restored(d),true),batch=b.solid,plan=lifePlan(d,.8,.4,'mixed')
    const boards=schedule(batch,b,plan,false).filter((p,i)=>batch.decking.has(i)||
      (p.stage==='Floors'&&!batch.joists.has(i)&&!batch.rails.has(i)&&!batch.braces.has(i)))
    const g=new BufferGeometry().setIndex(new BufferAttribute(stageIndex(batch).index,1))
    const mesh=new Mesh(g),apply=agingMesh(mesh,batch,b,plan)
    const pos=g.attributes.position.array
    for(const t of [plan.buildSeconds,plan.clearAt-.45,plan.clearAt-.2,plan.clearAt,plan.clearAt+.2]){
      apply(stateAt(plan,t))
      const drawn=new Set(g.index!.array.subarray(0,g.drawRange.count))
      let lowest=Infinity
      for(const p of boards)if(drawn.has(p.start)){
        if(p.stage==='Details')porch=true
        for(let i=3*p.start;i<3*p.end;i+=3)
          lowest=Math.min(lowest,pos[i+1]-b.layout.ground(pos[i],pos[i+2]))
      }
      expect(lowest,d.name+' at '+t).toBeLessThan(Infinity)
      expect(lowest,d.name+' at '+t).toBeGreaterThanOrEqual(-1e-5)
    }
    g.dispose()
    if(!Array.isArray(mesh.material))mesh.material.dispose()
  }
  expect(porch).toBe(true)
})
