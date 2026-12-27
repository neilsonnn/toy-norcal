import {describe,expect,it} from 'vitest'
import {update} from '../src/model/compose'
import {edges,resolve,validPath} from '../src/model/layout'
import {add} from '../src/model/math'
import {pushWall} from '../src/model/pose'
import {limits,readDesign,type Design} from '../src/model/recipe'
import {editRooms,movingRooms,originalCoop as coop} from '../src/model/rooms'

// Check the serialized floor in the scene rather than testing local points:
// the origin shifts and a docked room's socket is evaluated a second time.
function pull(d:Design,id:string,index:number,amount:number) {
  const f=resolve(d).frames.get(id)!,e=edges(f.path)[index]
  const saved=readDesign(JSON.parse(JSON.stringify(pushWall(d,f,index,amount))))
  const g=resolve(saved).frames.get(id)!
  expect(validPath(g.path)).toBe(true)
  f.path.forEach((p,i)=>{
    const moving=i===index||i===(index+1)%f.path.length
    const [x,,z]=f.toWorld(moving?add(p,e.out,amount):p)
    expect(g.base[i][0]).toBeCloseTo(x,5)
    expect(g.base[i][2]).toBeCloseTo(z,5)
  })
  const {y,wall,floors,roof,parent,dock}=f.region
  expect(g.region).toMatchObject({y,wall,floors,roof,parent,dock})
  return saved
}

describe('wall pulls',()=>{
  it('extends every face of the coop and its door shed far beyond the corner offset range',()=>{
    for(const {region:r} of resolve(coop).active)for(let i=0;i<4;i++){
      const next=pull(coop,r.id,i,5)
      const room=next.parts.find(p=>p.id===r.id)!
      expect(room.plan).toBe(r.plan)
      expect(room.skew).toBe(r.skew)
      expect(room.taper).toBe(r.taper)
      const axis=i%2?'span':'depth'
      expect(room[axis]).toBeGreaterThan(r[axis]+4.8)
      if(r.parent)expect(next.parts[0]).toEqual(coop.parts[0])
    }
  })
  it('compensates the socket on a tilted, turned parent and reverses the pull',()=>{
    const d=update(coop,'a',{pitch:19,roll:-11,turn:53})
    const out=pull(d,'b',3,4.75)
    const back=pull(out,'b',3,-4.75)
    const a=resolve(d).active[1],b=resolve(back).active[1]
    a.base.forEach((p,i)=>{
      expect(b.base[i][0]).toBeCloseTo(p[0],5)
      expect(b.base[i][2]).toBeCloseTo(p[2],5)
    })
  })
  it('stops at the size limits even on the narrow attached shed',()=>{
    for(const f of resolve(coop).active)for(let i=0;i<4;i++)for(const sign of [-1,1]){
      const next=readDesign(pushWall(coop,f,i,sign*60))
      const g=resolve(next).frames.get(f.region.id)!
      const axis=i%2?'span':'depth'
      expect(g.region[axis]).toBeCloseTo(limits[axis][sign>0?1:0],5)
      expect(validPath(g.path)).toBe(true)
    }
  })
  it('leaves unedited live channels moving without rounding their values',()=>{
    const d=update(coop,'a',{turn:0,x:.123456789})
    const sample=movingRooms(d,.17)
    const changed=pull(sample,'a',0,2)
    expect(changed.parts[0].span).toBe(sample.parts[0].span)
    expect(changed.parts[0].x).toBe(sample.parts[0].x)
    const later=movingRooms(editRooms(d,sample,changed),.42)
    expect(later.parts[0].span).toBe(movingRooms(d,.42).parts[0].span)
    expect(later.parts[0].depth).toBe(changed.parts[0].depth)
  })
  it('keeps an edited outline convex and can extend a custom floor',()=>{
    const d=update(coop,'a',{plan:'custom',corners:[[-.5,.5],[.5,.5],[.5,-.5],[-.5,-.5]]})
    expect(pull(d,'a',0,6).parts[0].plan).toBe('custom')
    const bay=update(coop,'b',{plan:'bay'})
    const f=resolve(bay).active[1]
    const next=readDesign(pushWall(bay,f,1,-5))
    const g=resolve(next).active[1]
    expect(validPath(g.path)).toBe(true)
    expect(g.base[1]).not.toEqual(f.base[1])
  })
})
