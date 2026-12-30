import {expect,it} from 'vitest'
import {Color,Mesh,MeshStandardNodeMaterial,Scene,ShadowNodeMaterial} from 'three/webgpu'
import {generate} from '../src/model/generate'
import {library} from '../src/model/library'
import {lifePlan,restored} from '../src/model/lifetime'
import {agingMesh} from '../src/view/lifetime'
import {faceCoordinates,makeBreakdown} from '../src/view/breakdown'

it('draws the four perimeter edges, never either side of the split',()=>{
  const coords=faceCoordinates(new Uint8Array([5,3]))
  expect([0,1,2].map(i=>coords.getY(i))).toEqual([1,1,1])
  expect([3,4,5].map(i=>coords.getZ(i))).toEqual([1,1,1])
  expect([coords.getX(1),coords.getZ(0),coords.getX(4),coords.getY(3)]).toEqual([0,0,0,0])
})

it('keeps original face boundaries on the extended repair mesh and restores its material',()=>{
  const design=library[0],b=generate(restored(design),true)
  const scene=new Scene(),material=new MeshStandardNodeMaterial()
  const mesh=new Mesh(undefined,material)
  mesh.geometry.userData.edgeMask=b.solid.edgeMask
  mesh.geometry.setIndex([0,1,2])
  scene.add(mesh)
  agingMesh(mesh,b.solid,b,lifePlan(design))
  const view=makeBreakdown(new Color(0xf4f2ed))
  view.render(scene,2,()=>{
    expect(mesh.material).not.toBe(material)
    expect(mesh.geometry.getAttribute('_faceEdge').count).toBe(mesh.geometry.getAttribute('position').count)
    expect(mesh.geometry.userData.edgeMask).toContain(5)
  })
  expect(mesh.material).toBe(material)
  view.dispose()
})

it('layers strokes on clay or the original finish while retaining ground shadows',()=>{
  const scene=new Scene(),material=new MeshStandardNodeMaterial({fog:false})
  const house=new Mesh(undefined,material),ground=new Mesh(undefined,new ShadowNodeMaterial())
  house.geometry.userData.edgeMask=new Uint8Array([5,3])
  scene.add(house,ground)
  const view=makeBreakdown(new Color(0xf4f2ed))
  for(const wire of [false,true])for(const clay of [false,true]){
    view.render(scene,1,()=>{
      expect(ground.material).toBeInstanceOf(ShadowNodeMaterial)
      expect(house.material.color.getHex()).toBe(clay?0xf4f2ed:0xffffff)
      expect(!!house.material.outputNode).toBe(wire)
      expect(house.material.fog).toBe(false)
    },wire,clay)
    expect(house.material).toBe(material)
  }
  view.dispose()
})

it('keeps lit clay matched to the paper when cached materials are reused',()=>{
  const background=new Color(0xf4f2ed),view=makeBreakdown(background),scene=new Scene()
  const timber=new Mesh(undefined,new MeshStandardNodeMaterial({color:0x352012}))
  const metal=new Mesh(undefined,new MeshStandardNodeMaterial({metalness:1}))
  scene.add(timber,metal)
  for(const shade of [0xf4f2ed,0x575757]){
    background.setHex(shade)
    view.render(scene,1,()=>{
      for(const mesh of [timber,metal]){
        expect(mesh.material).toBeInstanceOf(MeshStandardNodeMaterial)
        expect(mesh.material.color.getHex()).toBe(shade)
        expect(mesh.material.metalness).toBe(0)
        expect(mesh.material.roughness).toBe(1)
      }
    },false,true)
  }
  expect(timber.material.color.getHex()).toBe(0x352012)
  expect(metal.material.metalness).toBe(1)
  view.dispose()
})
