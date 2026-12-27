import {describe,expect,it} from 'vitest'
import {generate,type Building} from '../src/model/generate'
import {library} from '../src/model/library'
import {facadeSettings,readDesign,section,type Region} from '../src/model/recipe'
import type {Stage} from '../src/model/joinery'

const house=(changes:Partial<Region>={})=>({...library[0],parts:[section('a','Cabin',{
  span:4,depth:4,wall:2.5,roof:'flat',door:'none',room:'empty',cladding:'lap',
  window:'grid',wear:0,trim:0,...changes
})]})

function stock({solid}:Building,stage:Stage,face?:'front'|'back'){
  const values:number[]=[]
  for(const r of solid.ranges)if(r.stage===stage){
    for(let i=3*r.start;i<3*(r.start+r.count);i+=3){
      const [x,y,z]=solid.position.subarray(i,i+3)
      if(face&&(Math.abs(x)>1.8||(face==='front'?z:-z)<1.85))continue
      values.push(x,y,z,solid.surface[i])
    }
  }
  return values
}

describe('Wall finishes',()=>{
  it('keeps only explicit overrides and validates them when reading a saved recipe',()=>{
    const d=house({other:{front:{cladding:'shakes',trim:.78},back:{window:'pane'}}})
    const [r]=readDesign(d).parts
    expect(r.other).toEqual(d.parts[0].other)
    expect(facadeSettings(r,'front')).toMatchObject({window:'grid',cladding:'shakes',trim:.78})
    expect(facadeSettings(r,'back')).toMatchObject({window:'pane',cladding:'lap',trim:0})
    for(const front of [{trim:-.09},{trim:1.1},{cladding:'tile'}])
      expect(()=>readDesign({...d,parts:[{...r,other:{front}}]})).toThrow()
  })

  it('cuts local siding and window trim like a whole-room finish without affecting other sides or the roof',()=>{
    const defaults=generate(house(),true)
    const finish={cladding:'shakes',trim:1} as const
    const uniform=generate(house(finish),true)
    const doc=house({other:{front:finish}})
    const snapshot=structuredClone(doc)
    const partial=generate(doc,true)
    expect(doc).toEqual(snapshot)
    for(const stage of ['Cladding','Windows'] as const){
      const front=stock(partial,stage,'front')
      expect(front.length).toBeGreaterThan(0)
      expect(front).toEqual(stock(uniform,stage,'front'))
      expect(front).not.toEqual(stock(defaults,stage,'front'))
      expect(stock(partial,stage,'back')).toEqual(stock(defaults,stage,'back'))
    }
    expect(stock(partial,'Roof')).toEqual(stock(defaults,'Roof'))
  })

  it('omits windows on open and bare-frame walls and supports a closed side on an otherwise open room',()=>{
    const open=generate(house({cladding:'open',other:{front:{cladding:'batten'}}}))
    expect(stock(open,'Cladding','front').length).toBeGreaterThan(0)
    expect(stock(open,'Cladding','back')).toHaveLength(0)
    expect(open.solid.uprights.size).toBe(2)
    expect(open.space.volumes.filter(v=>v.kind==='window')).toHaveLength(1)
    const mixed=generate(house({door:'plank',other:{front:{cladding:'open'},back:{cladding:'frame'}}}))
    expect(mixed.space.volumes.some(v=>v.kind==='door')).toBe(false)
    expect(mixed.space.volumes.filter(v=>v.kind==='window')).toHaveLength(2)
    for(const side of ['front','back'] as const)expect(stock(mixed,'Cladding',side)).toHaveLength(0)
    expect(stock(mixed,'Structure','back').length).toBeGreaterThan(0)
    expect(stock(mixed,'Structure','front')).toHaveLength(0)
  })
})
