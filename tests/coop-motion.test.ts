import {describe,expect,it} from 'vitest'
import {update} from '../src/model/compose'
import {generate} from '../src/model/generate'
import {authored as library} from '../src/model/library'
import {readDesign} from '../src/model/recipe'
import {editRooms,movingRooms,originalCoop} from '../src/model/rooms'
import {clearance} from '../src/model/siting'

describe('Old coop study',()=>{
  it('loops through the exact original with fixed materials, attitude and site',()=>{
    expect(movingRooms(originalCoop,0)).toEqual(library[0])
    expect(movingRooms(originalCoop,1)).toEqual(library[0])
    const sample=movingRooms(originalCoop,.25)
    const [main,wing]=originalCoop.parts
    expect(sample.lot).toEqual(originalCoop.lot)
    expect(sample.parts[0]).toEqual({...main,span:main.span+.14,depth:main.depth-.075,
      taper:expect.closeTo(main.taper-.04),wall:main.wall+.02})
    expect(sample.parts[1]).toEqual({...wing,span:wing.span+.10,z:wing.z+.48,
      x:expect.closeTo(wing.x+.035),wall:wing.wall+.035})
  })
  it('maintains the opening, shared wall, posts and porch fittings along the slide',()=>{
    const first=generate(originalCoop)
    for(let i=0;i<32;i++){
      const b=generate(readDesign(movingRooms(originalCoop,i/32)))
      const [main,wing]=b.layout.active
      const gap=clearance(main.base,wing.base)
      expect(gap).toBeLessThan(-.2)
      expect(gap).toBeGreaterThan(-.36)
      expect(wing.entry?.active).toBe(true)
      expect(b.space.volumes.filter(v=>v.kind==='passage')).toHaveLength(2)
      expect(b.rocks.map(r=>r.type)).toEqual(first.rocks.map(r=>r.type))
      expect(b.props.map(p=>p.type)).toEqual(first.props.map(p=>p.type))
    }
  })
  it('keeps edited dimensions while untouched channels continue moving',()=>{
    const sample=movingRooms(originalCoop,.36)
    const edit=update(update(sample,'a',{taper:-.036,depth:3.6}),'b',{z:-.2})
    const saved=editRooms(originalCoop,sample,edit)
    const next=movingRooms(readDesign(saved),.75)
    expect(next.parts[0]).toEqual({...movingRooms(originalCoop,.75).parts[0],taper:-.036,depth:3.6})
    expect(next.parts[1]).toEqual({...movingRooms(originalCoop,.75).parts[1],z:-.2})
  })
})
