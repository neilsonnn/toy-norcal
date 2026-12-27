import {describe,it,expect} from 'vitest'
import {generate,type Building} from '../src/model/generate'
import {section,type Region} from '../src/model/recipe'
import {distance,bounds,type P} from '../src/model/math'
import {movingRooms,originalCoop,threeRooms} from '../src/model/rooms'

function flat(wing:Partial<Region>={}){
  const options={depth:3,door:'none',window:'none',other:{front:{window:'grid',width:.91}}} as const
  return generate({...originalCoop,parts:[
    section('a','Cabin',{...options,span:3.2}),
    section('b','Side room',{...options,parent:'a',dock:'right',y:0,span:3.1,wall:2.32,...wing}),
  ]})
}

function panes(b:Building,id:string){
  const points:P[]=[],v=b.panes.position
  for(const segment of b.panes.ranges)if(segment.id===id&&segment.stage==='Windows'){
    for(let i=segment.start*3;i<(segment.start+segment.count)*3;i+=3)points.push([v[i],v[i+1],v[i+2]])
  }
  return points
}

describe('Shared sash trim',()=>{
  it('gives two nearly flush facades a common post and matching sill and head',()=>{
    const b=flat(),left=bounds(panes(b,'a')),right=bounds(panes(b,'b'))
    expect(left.max[0]).toBeCloseTo(right.min[0])
    expect(left.min[1]).toBeCloseTo(right.min[1])
    expect(left.max[1]).toBeCloseTo(right.max[1])
    let posts=0,start=0
    const v=b.solid.position
    for(const end of b.solid.ends){
      const pts:P[]=[]
      for(let i=start*3;i<end*3;i+=3)pts.push([v[i],v[i+1],v[i+2]])
      const {size,center}=bounds(pts)
      if(size[1]>1&&size[0]<.15&&Math.abs(center[0]-left.max[0])<.12&&Math.abs(center[2]-1.525)<.1)posts++
      start=end
    }
    expect(posts).toBe(1)
  })
  it('meets on a return wall in the study and separates at different heights',()=>{
    const shared=(t:number)=>{
      const b=generate(threeRooms(t).design),wing=panes(b,'r')
      return new Set(panes(b,'m').filter(p=>wing.some(q=>distance(p,q)<.001)).map(p=>p[1]))
    }
    expect(shared(.9).size).toBe(2)
    expect(shared(.5).size).toBe(0)
  })
  it('leaves an entrance and a remote room clear',()=>{
    const door=flat({door:'plank',jamb:-.85})
    expect(door.layout.frames.get('b')!.entry?.active).toBe(true)
    const entrance=door.space.volumes.find(v=>v.kind==='door')!
    expect(bounds(panes(door,'a')).max[0]).toBeLessThan(entrance.min[0])
    expect(door.space.volumes.find(v=>v.kind==='window'&&v.id==='b')!.min[0]).toBeGreaterThan(entrance.max[0])
    const far=flat({x:.4})
    expect(bounds(panes(far,'b')).min[0]-bounds(panes(far,'a')).max[0]).toBeGreaterThan(.5)
  })
  it('keeps the salvaged casement hinged alongside the fixed light as the coop slides',()=>{
    for(const t of [0,.25,.5,.75]){
      const b=generate(movingRooms(originalCoop,t)),f=b.layout.frames.get('a')!
      const glass=panes(b,'a').map(f.toLocal)
      expect(bounds(glass).max[2]).toBeGreaterThan(f.region.depth/2+.33)
      expect(b.space.volumes.filter(v=>v.kind==='window'&&v.key.startsWith('a/0/'))).toHaveLength(2)
    }
  })
})
