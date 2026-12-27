import {describe,expect,it} from 'vitest'
import {independent} from '../src/model/independent'
import {resolve} from '../src/model/layout'
import {authored,library} from '../src/model/library'
import {translatePlan} from '../src/model/pose'
import {readDesign,section,type Design} from '../src/model/recipe'

function check(original:Design){
  const before=resolve(original)
  const flat=independent(original)
  expect(independent(flat)).toBe(flat)
  const saved=readDesign(JSON.parse(JSON.stringify(flat)))
  const site=resolve(saved)
  for(const [id,f] of site.frames){
    const old=before.frames.get(id)!
    expect(f.region.parent).toBeNull()
    expect(f.region.dock).toBe('free')
    expect(f.visible).toBe(old.visible)
    if(old.region.dock==='above')expect(f.region.foot).toBe('none')
    f.matrix.elements.forEach((v,i)=>expect(v).toBeCloseTo(old.matrix.elements[i],9))
    const moved=resolve(translatePlan(saved,site,id,1.7,-.6))
    expect(moved.frames.get(id)!.matrix.elements[12]).toBeCloseTo(f.matrix.elements[12]+1.7,1)
    for(const [other,still] of site.frames)if(other!==id){
      expect(moved.frames.get(other)!.matrix.elements).toEqual(still.matrix.elements)
    }
  }
}

describe('independent sections',()=>{
  it('preserves the 50 authored poses and allows each room to move alone',()=>{
    expect(authored).toHaveLength(50)
    expect(library).toEqual(authored.map(independent))
    for(const d of authored)check(d)
  })
  it('bakes nested rotations, shared uphill lift and inherited visibility before detaching',()=>{
    const a=section('a','Cabin',{pitch:5,roll:-4,turn:24,y:.31})
    const b=section('b','Lean-to',{parent:'a',dock:'right',y:0,turn:-19,pitch:-2})
    const c=section('c','Cabin',{parent:'b',dock:'above',y:.3,roll:6})
    const d={...authored[0],lot:{...authored[0].lot,grade:21,aspect:90},parts:[a,b,c]}
    expect(resolve(d).frames.get('a')!.matrix.elements[13]).toBeGreaterThan(a.y)
    check(d)
    check({...d,parts:[a,{...b,hidden:true},c]})
    expect(independent(d).parts[1].parent).toBeNull()
    expect(d.parts[1].parent).toBe('a')
  })
})
