import {describe,expect,it} from 'vitest'
import {OrthographicCamera,Vector3} from 'three'
import {dragDesign,type Handle} from '../src/model/direct'
import {generate} from '../src/model/generate'
import {edges,resolve,validPath} from '../src/model/layout'
import {distance,type P} from '../src/model/math'
import {readDesign} from '../src/model/recipe'
import {originalCoop as coop,originalRooms} from '../src/model/rooms'
import {dragOffset,wallOffset} from '../src/view/direct'
import {features,nearest} from '../src/view/handles'

const layout=resolve(coop),main=layout.active[0],wing=layout.active[1]
const edit=(kind:Handle['kind'],delta:P,id='a',index=0)=>dragDesign(coop,layout,{id,kind,index},delta,!!delta[1])

describe('direct viewport edits',()=>{
  it('moves the attached shed in world XZ without displacing its parent',()=>{
    const d=edit('floor',[.41,0,-.32],'b')
    expect(d.parts[0]).toBe(coop.parts[0])
    const [x,,z]=wing.base[0],[u,,v]=resolve(d).active[1].base[0]
    expect(Math.abs(u-x-.41)).toBeLessThan(.01)
    expect(Math.abs(v-z+.32)).toBeLessThan(.01)
    expect(d.parts[1].y).toBe(wing.region.y)
    expect(edit('floor',[0,.48,0],'b')).toBe(coop)
  })
  it('pushes a face as a unit and keeps the other wall fixed',()=>{
    const d=edit('wall',[0,0,.56])
    const f=resolve(d).active[0],a=edges(main.base),b=edges(f.base)
    expect(distance(a[0].mid,b[0].mid)).toBeGreaterThan(.45)
    expect(Math.abs(a[0].len-b[0].len)).toBeLessThan(.001)
    for(const i of [2,3])for(const axis of [0,2])expect(f.base[i][axis]).toBeCloseTo(main.base[i][axis],5)
    expect(edit('wall',[0,.32,0])).toBe(coop)
    expect(generate(readDesign(d)).triangles).toBeGreaterThan(0)
  })
  it('assigns wall height to the roof and keeps even vertical wall drags in plan',()=>{
    const roof=edit('roof',[0,.32,0])
    expect(roof.parts[0]).toEqual({...main.region,wall:2.4})
    const camera=new OrthographicCamera()
    camera.position.set(10,9,16);camera.lookAt(0,0,0);camera.updateMatrixWorld()
    const v=wallOffset(0,145,56,camera.matrixWorld.elements,main,0)
    const d=dragDesign(coop,layout,{kind:'wall',id:'a',index:0},v,true)
    expect(d.parts[0].depth).toBeGreaterThan(main.region.depth+1.3)
    expect(d.parts[0].wall).toBe(main.region.wall)
    expect(d.parts[0].y).toBe(main.region.y)
  })
  it('tapers one end, flares eaves, and changes the pitch at a shed corner',()=>{
    const f=resolve(edit('base',[.32,0,0])).active[0]
    expect(edges(f.path)[0].len).toBeGreaterThan(edges(main.path)[0].len+.55)
    expect(f.path.slice(2)).toEqual(main.path.slice(2))
    const flared=edit('eave',[0,0,.25])
    expect(flared.parts[0].flare).toBeGreaterThan(.1)
    expect(resolve(flared).active[0].path).toEqual(main.path)
    const tilted=edit('corner',[0,.3,0])
    expect(tilted.parts[0].rise).toBeGreaterThan(main.region.rise)
    expect(tilted.parts[0].fall).toBeGreaterThan(main.region.fall)
  })
  it('keeps corner drags local and limits severe pulls to convex footprints',()=>{
    for(const kind of ['foot','corner','post'] as const){
      const f=resolve(edit(kind,[.27,0,.15])).active[0]
      expect(f.path[0]).not.toEqual(main.path[0])
      expect(f.path.slice(1)).toEqual(main.path.slice(1))
    }
    for(const kind of ['wall','base','foot','eave','corner','post'] as const){
      for(const id of ['a','b'])for(let i=0;i<4;i++){
        const d=readDesign(edit(kind,[12,0,-35],id,i))
        expect(validPath(resolve(d).frames.get(id)!.path)).toBe(true)
      }
    }
  })
  it('projects a locked plane onto the cursor and keeps vertical pulls upright',()=>{
    const camera=new OrthographicCamera(-500,500,300,-300,.08,500)
    camera.position.set(10,9,16);camera.lookAt(0,0,0);camera.zoom=56
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    for(const vertical of [false,true]){
      const p=dragOffset(75,-33,camera.zoom,camera.matrixWorld.elements,vertical)
      if(vertical)expect([p[0],p[2]]).toEqual([0,0])
      else expect(p[1]).toBe(0)
      const projected=new Vector3(...p).project(camera)
      expect(projected.x*500).toBeCloseTo(vertical?0:75)
      expect(projected.y*300).toBeCloseTo(33)
    }
    for(const d of [coop,originalRooms]){
      const list=features(resolve(d),camera,1000,600,false)
      expect(list.every(f=>f.path.flat().every(Number.isFinite))).toBe(true)
      expect(nearest(list,0,0,10)).toBeUndefined()
    }
  })
  it('prefers a visible corner to a face but rejects an occluded one',()=>{
    const front={id:'a',color:'#fff',kind:'wall' as const,index:0,path:[[0,0,1],[50,0,1],[50,50,1],[0,50,1]] as P[]}
    const corner={...front,kind:'corner' as const,id:'b',path:[[25,25,0]] as P[]}
    expect(nearest([front,corner],22,25,10)?.kind).toBe('wall')
    corner.path[0][2]=1
    expect(nearest([front,corner],22,25,10)?.kind).toBe('corner')
  })
})
