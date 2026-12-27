import {describe,expect,it} from 'vitest'
import {Ray,Vector3} from 'three'
import {generate,type Building} from '../src/model/generate'
import {authored,library} from '../src/model/library'
import {independent} from '../src/model/independent'
import {resolve} from '../src/model/layout'
import {connections} from '../src/model/passages'
import {section,type Design,type Region} from '../src/model/recipe'
import {threeRooms} from '../src/model/rooms'

function portals(d:Design){
  return [...connections(resolve(d))].flatMap(([id,rows])=>rows.map(p=>
    [id,p.edge,...[p.left,p.right,p.high].map(v=>v.toFixed(5))]))
}

function rooms(change:Partial<Region>={}){
  const bare={door:'none',window:'none',room:'empty',roof:'flat',wall:2.35,y:.5} as const
  return generate({...library[0],lot:{...library[0].lot,grade:0},parts:[
    section('a','Cabin',{...bare,span:4,depth:4}),
    section('b','Cabin',{...bare,x:3.33,span:3,depth:3,...change}),
  ]})
}

// Check the actual stock on the path between the two rooms.
function blocked(b:Building,z:number){
  const ray=new Ray(new Vector3(1.4,1.5,z),new Vector3(1,0,0)),hit=new Vector3()
  const point=(i:number)=>new Vector3().fromArray(b.solid.position,i*3)
  for(const r of b.solid.ranges)if(r.stage==='Structure'||r.stage==='Cladding'){
    for(let i=r.start;i<r.start+r.count;i+=3)
      if(ray.intersectTriangle(point(i),point(i+1),point(i+2),false,hit)&&hit.x<2.5)return true
  }
  return false
}

describe('Independent room contacts',()=>{
  it('preserves the authored aperture positions in the free collection and moving dome',()=>{
    for(const [i,d] of authored.entries())expect(portals(library[i]),d.name).toEqual(portals(d))
    for(const t of [0,.25,.5,.75]){
      const d=threeRooms(t).design
      const free=portals(independent(d))
      expect(free).toHaveLength(4)
      expect(free).toEqual(portals(d))
    }
  })
  it('keeps one shared partition with a clear doorway, including a flush join',()=>{
    for(const x of [3.33,3.5]){
      const b=rooms({x})
      expect(b.space.volumes.filter(v=>v.kind==='passage')).toHaveLength(2)
      expect(blocked(b,0)).toBe(false)
      expect(blocked(b,1)).toBe(true)
    }
    expect(blocked(rooms({passage:'closed'}),0)).toBe(true)
  })
  it('restores the walls on separation and rejects misplaced doorways',()=>{
    for(const change of [{x:3.54},{y:3.5},{z:3.41},{x:0},{passage:'closed'}] as const){
      const b=rooms(change)
      expect(b.space.volumes.some(v=>v.kind==='passage')).toBe(false)
    }
    expect(blocked(rooms({x:3.54}),0)).toBe(true)
  })
})
