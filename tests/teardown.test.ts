import {expect,it} from 'vitest'
import {BufferAttribute,BufferGeometry,Mesh} from 'three/webgpu'
import {stageIndex} from '../src/model/assembly'
import {generate} from '../src/model/generate'
import {library} from '../src/model/library'
import {lifePlan,restored,schedule,stateAt} from '../src/model/lifetime'
import {sharedSite} from '../src/model/sharedSite'
import {agingMesh} from '../src/view/lifetime'

it('drops the roof while the walls are still up, then lands the frame before clearance',()=>{
  let roofChecks=0,wallChecks=0
  for(const d of sharedSite(library).placements.values()){
    const plan=lifePlan(d,.8,.4,'mixed'),b=generate(restored(d),true)
    const batch=b.solid,pieces=schedule(batch,b,plan,false)
    const g=new BufferGeometry().setIndex(new BufferAttribute(stageIndex(batch).index,1))
    const mesh=new Mesh(g),apply=agingMesh(mesh,batch,b,plan)
    const pos=g.attributes.position.array
    function seek(step:number){
      apply(stateAt(plan,plan.clearAt+plan.clearSeconds*step/8))
      const drawn=new Set(g.index!.array.subarray(0,g.drawRange.count))
      let roof=0,wall=0,cladding=0,top=0,rim=0,joists=0,other=0
      for(const [j,p] of pieces.entries()){
        if(!drawn.has(p.start))continue
        if(p.stage==='Footings'&&batch.joists.has(j))rim++
        else if(p.stage==='Floors'&&batch.joists.has(j)&&p.base)joists++
        else if(p.stage!=='Footings'||!batch.piles.has(j))other++
        if(batch.plates.has(j))expect(p.roof).toBe(true)
        if(p.stage==='Cladding')cladding++
        for(let i=p.start*3;i<p.end*3;i+=3){
          const h=pos[i+1]-b.layout.ground(pos[i],pos[i+2])
          top=Math.max(top,h)
          if(p.roof)roof=Math.max(roof,h)
          else if(p.stage==='Structure'||p.stage==='Cladding')wall=Math.max(wall,h)
        }
      }
      return {roof,wall,cladding,top,rim,joists,other}
    }
    const start=seek(0),bend=seek(1),impact=seek(2),fall=seek(3),pile=seek(4)
    expect(impact.cladding,d.name).toBe(start.cladding)
    if(start.roof>2){
      roofChecks++
      expect(bend.roof,d.name).toBeLessThan(start.roof)
      expect(impact.roof,d.name).toBeLessThan(bend.roof)
    }
    if(start.wall>2){
      wallChecks++
      expect(bend.wall,d.name).toBeGreaterThan(start.wall*.9)
      expect(fall.wall,d.name).toBeLessThan(impact.wall)
    }
    expect(pile.top,d.name).toBeLessThan(.9)
    const framing=seek(6),edge=seek(7)
    expect(framing.joists,d.name).toBeGreaterThan(0)
    expect(edge.joists,d.name).toBe(0)
    expect(edge.rim,d.name).toBe(framing.rim)
    for(const outline of [framing,edge]){
      expect(outline.other,d.name).toBe(0)
      expect(outline.rim,d.name).toBeGreaterThanOrEqual(3)
      expect(outline.top,d.name).toBeLessThan(.4)
    }
    expect(seek(8).top).toBe(0)
    expect(seek(1)).toEqual(bend)
    g.dispose()
    if(!Array.isArray(mesh.material))mesh.material.dispose()
  }
  expect(roofChecks).toBeGreaterThan(35)
  expect(wallChecks).toBeGreaterThan(35)
}, 20000)
