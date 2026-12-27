import {describe,expect,it} from 'vitest'
import {Ray,Vector3} from 'three'
import {damage} from '../src/model/compose'
import {generate,type Building} from '../src/model/generate'
import {library} from '../src/model/library'
import {readDesign,section,skins,type Region} from '../src/model/recipe'

const fixture=(change:Partial<Region>={})=>({...library[0],parts:[section('a','Cabin',{
  span:3,depth:3,y:.5,wall:2.4,door:'none',room:'empty',roof:'shed',window:'grid',panes:4,
  width:.8,height:.5,sill:.25,cladding:'lap',...change,
})]})

// Find the stock at an actual point in the front window, avoiding the wall behind it.
function at(b:Building,x:number,y:number){
  const ray=new Ray(new Vector3(x,y,3),new Vector3(0,0,-1)),hit=new Vector3()
  const point=(i:number)=>new Vector3().fromArray(b.solid.position,i*3)
  let start=0
  for(const [index,end] of b.solid.ends.entries()){
    for(let i=start;i<end;i+=3)if(ray.intersectTriangle(point(i),point(i+1),point(i+2),false,hit)&&hit.z>1.2)return index
    start=end
  }
}

describe('Worn and abandoned windows',()=>{
  it('replaces full glass roofs in saved recipes and retains wall windows',()=>{
    expect(skins).not.toContain('glass')
    for(const roof of ['lean','dome'] as const){
      const d=fixture({roof,skylights:0})
      const restored=readDesign({...d,parts:[{...d.parts[0],cover:'glass'}]})
      expect(restored.parts[0].cover).toBe(roof==='dome'?'shingle':'boards')
      const b=generate(restored)
      expect(b.panes.ranges.some(r=>r.stage==='Roof')).toBe(false)
      expect(b.panes.ranges.some(r=>r.stage==='Windows')).toBe(true)
    }
  })
  it('leaves no glass or muntins in any of the damaged designs',()=>{
    for(const d of library){
      const b=generate({...d,parts:d.parts.map(p=>({...p,...damage(.68)}))})
      expect(b.panes.count,d.name).toBe(0)
      expect(b.panes.ends).toEqual([])
      expect(b.solid.muntins.size,d.name).toBe(0)
      expect(b.solid.count).toBeGreaterThan(0)
    }
  })
  it('keeps the cut opening, sill and header while clearing the middle',()=>{
    const b=generate(fixture(damage(.41)))
    expect(b.panes.count).toBeGreaterThan(0)
    expect(b.solid.muntins.has(at(b,0,1.7)!)).toBe(true)
    expect(b.solid.muntins.has(at(b,0,1.1)!)).toBe(false)
    for(const decay of [{loss:.12},{gaps:.1},{...damage(.68),swing:27}]){
      const broken=generate(fixture(decay))
      expect(broken.panes.count).toBe(0)
      expect(at(broken,0,1.7)).toBeUndefined()
      expect(at(broken,0,1.1)).toBeDefined()
      expect(at(broken,0,2.3)).toBeDefined()
    }
  })
  it('only strips glazing in the damaged room, including double doors and monitor panes',()=>{
    const {parts:[a],...d}=fixture({door:'pair',roof:'monitor',cover:'boards',wear:1})
    const b=generate({...d,parts:[a,{...a,id:'b',x:3,...damage(.924)}]})
    expect(b.panes.ranges.length).toBeGreaterThan(0)
    expect(b.panes.ranges.every(r=>r.id==='a')).toBe(true)
    expect(b.panes.ranges.some(r=>r.stage==='Roof')).toBe(true)
    expect(b.panes.ranges.some(r=>r.stage==='Windows')).toBe(true)
  })
  it('prepares one draped sheet as a single piece and keeps the timber underneath the paint',()=>{
    const d=fixture({stove:true,wear:0})
    const fresh=generate(d).solid,old=generate(fixture({...damage(.924),stove:true})).solid
    const prepared=generate(d,true).solid
    expect(fresh.tarps.size).toBe(0)
    for(const batch of [old,prepared]){
      expect(batch.tarps.size).toBe(1)
      const [i]=batch.tarps
      expect(batch.ends[i]-(batch.ends[i-1]??0)).toBeGreaterThan(60)
    }
    expect(prepared.flues.size).toBe(4)
    const ends=new Set(prepared.ends)
    expect(prepared.ranges.every(r=>ends.has(r.start+r.count))).toBe(true)
    const paint=(batch:typeof fresh)=>[...batch.painted].map(i=>batch.surface[(batch.ends[i]-1)*3])
    expect(paint(fresh).length).toBeGreaterThan(0)
    expect(Math.min(...paint(fresh))).toBeGreaterThan(.7)
    expect(Math.max(...paint(old))).toBeLessThan(.3)
    expect(Math.max(...paint(prepared))).toBeLessThan(.3)
    for(const i of prepared.painted)expect(prepared.muntins.has(i)||prepared.tarps.has(i)).toBe(false)
  })
})
