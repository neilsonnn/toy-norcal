import {describe,expect,it} from 'vitest'
import {generate} from '../src/model/generate'
import {library} from '../src/model/library'
import {buildAt,lifePlan,present,restored,schedule,stateAt} from '../src/model/lifetime'

function canvas(index:number){
  const d=library[index],plan=lifePlan(d),b=generate(restored(d),true)
  const stock=schedule(b.solid,b,plan,false)
  const sheet=stock.find(p=>p.roofTarp)!
  const room=stateAt(plan,0).rooms[sheet.room]
  return {b,stock,sheet,room}
}

describe('Temporary roof canvas',()=>{
  it('covers the exposed frame and comes off as soon as the roof is closed',()=>{
    const {sheet,room}=canvas(5)
    const visible=(built:number)=>present(sheet,{...room,built})
    expect(visible(buildAt.frame)).toBe(false)
    expect(visible(buildAt.infill)).toBe(true)
    expect(visible(buildAt.Roof)).toBe(false)
    expect(visible(1)).toBe(false)
    expect(generate(restored(library[5])).solid.roofTarps.size).toBe(0)
  })

  it('only returns over broken boards, then drops out with the frame',()=>{
    const {sheet,room,b,stock}=canvas(5)
    expect(sheet.patchAt).toBeLessThan(1)
    expect(sheet.patchOffset![1]).toBeGreaterThan(0)
    const broken=stock.some((p,i)=>p.room===sheet.room&&p.stage==='Roof'&&
      !b.solid.rafters.has(i)&&Math.abs(p.lost+.05-sheet.patchAt)<1e-8)
    expect(broken).toBe(true)
    const repair={...room,built:1,decay:sheet.patchAt}
    expect(present(sheet,{...repair,decay:sheet.patchAt-.001})).toBe(false)
    expect(present(sheet,repair)).toBe(true)
    expect(present(sheet,{...repair,decay:1})).toBe(false)
  })

  it('takes the canvas down when the last roof boards go',()=>{
    const {sheet,room}=canvas(0)
    expect(sheet.covered).toBe(true)
    expect(present(sheet,{...room,built:1,decay:1})).toBe(false)
  })
})
