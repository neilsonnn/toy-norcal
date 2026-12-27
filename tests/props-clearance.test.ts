import { describe, expect, it } from 'vitest'
import { cell, contains } from '../src/model/convex'
import { generate, type Building } from '../src/model/generate'
import { library } from '../src/model/library'
import { bounds } from '../src/model/math'
import { fittings, section, type Region } from '../src/model/recipe'

function house(options:Partial<Region>,...extra:Region[]){
  const cabin=section('a','Cabin',{span:5.8,depth:3.5,y:0.3,room:'empty',window:'none',door:'none',...options})
  return generate({...library[0],lot:{...library[0].lot,grade:0},parts:[cabin,...extra]})
}
function placed(building:Building,key:string){
  return building.space.volumes.find(v=>v.kind==='prop'&&v.id==='a'&&v.key===key)
}
describe('Room-local fittings',()=>{
  it('reserves each fixture on an unobstructed facade',()=>{
    for(const fitting of fittings){
      const g=house({fitting,turn:31})
      const fixture=placed(g,fitting)
      if(fitting==='none'){expect(fixture).toBeUndefined();continue}
      expect(fixture?.points,fitting).toHaveLength(8)
      const envelope=cell(fixture!.points)!
      for(const item of g.props)expect(contains(envelope,item.p),fitting).toBe(true)
    }
  })
  it('slides a bench along the wall as an adjacent wing moves, but clears an elevated wing',()=>{
    const fit=(x:number,y:number)=>{
      const wing=section('b','Side room',{parent:'a',dock:'front',span:1.5,depth:2,x,y,window:'none',room:'empty'})
      const g=house({fitting:'bench'},wing)
      return bounds(placed(g,'bench')!.points)
    }
    const a=fit(0.27,0),b=fit(0.37,0)
    expect(a.min[2]).toBeGreaterThan(1.75)
    expect(a.max[0]).toBeLessThan(-0.47)
    expect(b.center[0]-a.center[0]).toBeCloseTo(0.1,1)
    expect(fit(0.03,0).center[0]-fit(-0.03,0).center[0]).toBeCloseTo(0.06,1)
    expect(fit(0.27,3).center[0]).toBeCloseTo(0)
  })
  it('keeps a lantern clear of glazing and a workbench out of the entry',()=>{
    const g=house({window:'pane',sill:0.12,height:0.78,width:0.56,fitting:'lantern'})
    const lantern=bounds(placed(g,'lantern')!.points)
    expect(lantern.min[2]).toBeGreaterThan(1.6)
    expect(Math.abs(lantern.center[0])).toBeGreaterThan(1.56)
    const entry=house({fitting:'clutter',door:'plank',jamb:-0.15})
    const props=bounds(placed(entry,'clutter')!.points)
    const door=bounds(entry.space.volumes.find(v=>v.kind==='door')!.points)
    expect(props.min[0]).toBeGreaterThan(door.max[0])
    expect(props.min[2]).toBeGreaterThan(1.75)
  })
  it('keeps the mug, pottery and buckets inside their own assembly after site transforms',()=>{
    for(const design of library){
      const g=generate(design)
      const boxes=g.space.volumes.filter(v=>v.kind==='prop')
      for(const p of g.props){
        const held=boxes.some(v=>v.id===p.id&&contains(cell(v.points)!,p.p))
        expect(held,design.name+' '+p.id+' '+p.type).toBe(true)
      }
    }
  })
  it('skips blocked furniture and fixtures rather than letting props escape into another room',()=>{
    const occupied=section('b','Cabin',{span:10,depth:10,wall:4,y:0.3,room:'empty',window:'none',door:'none'})
    const g=house({room:'workshop',fitting:'clutter'},occupied)
    expect(g.props).toHaveLength(0)
    expect(placed(g,'workshop')).toBeUndefined()
    expect(placed(g,'clutter')).toBeUndefined()
  })
})
