import {expect,it} from 'vitest'
import {BoxGeometry,Group,InstancedMesh,Matrix4,Mesh,MeshStandardNodeMaterial,Texture,Vector3} from 'three/webgpu'
import {float,positionLocal,uniform} from 'three/tsl'
import {installers} from '../src/view/meshes'

it('switches the whole yard fade together without changing reflections or foundation stones',()=>{
  const parts=new Map(['fern','grass','tuft','pebble'].map(k=>[k,new BoxGeometry()]))
  const tree={name:'Pine_B_XL1',family:'Trees' as const,geometry:new BoxGeometry()}
  const reflected=new MeshStandardNodeMaterial({fog:false})
  reflected.positionNode=positionLocal
  const grove=()=>new Group().add(new Mesh(tree.geometry.clone(),reflected))
  const kit=installers([tree],new Map(),{parts,grass:new Texture(),fern:new Texture(),dispose(){}},grove,uniform(0),undefined,()=>float(0))
  const scraps=new Mesh(new BoxGeometry(),new MeshStandardNodeMaterial())
  const garden:Parameters<typeof kit.plant>[0]={
    trees:[{x:0,z:0,yaw:0,scale:1,name:tree.name}],
    plants:(['fern','grass','tuft'] as const).map(name=>({name,x:0,y:0,z:0,size:1,yaw:0})),
    stones:[{type:'pebble',id:'',p:[1,0,-4],size:[1,1,1],yaw:0}]
  }
  const yard=kit.plant({...garden,stones:[]},undefined,undefined,scraps)
  const supports=kit.objects()
  supports.update(garden.stones.map(s=>({...s,id:'main'})))
  // Gravel can first appear after the cover has already disabled the fade.
  yard.fadeYard(false)
  yard.update(garden)
  expect((yard.group.getObjectByName('pebble') as Mesh).material).toMatchObject({fog:false})
  for(const enabled of [true,false,true]){
    yard.fadeYard(enabled)
    expect((yard.trees.children[0] as Mesh).material).toMatchObject({fog:enabled})
    for(const name of ['fern','grass','tuft','pebble']){
      expect((yard.group.getObjectByName(name) as Mesh).material).toMatchObject({fog:enabled})
    }
    expect(scraps.material.fog).toBe(enabled)
    expect((supports.group.children[0] as InstancedMesh).material).toMatchObject({fog:true})
    expect(reflected.fog).toBe(false)
  }
  supports.dispose()
  scraps.material.dispose()
  yard.dispose()
  kit.dispose()
  reflected.dispose()
  tree.geometry.dispose()
})

it('keeps plant, rock and stump origins on the moving ground through slope reversals and new cuts',()=>{
  const parts=new Map(['fern','grass','tuft','pebble'].map(k=>[k,new BoxGeometry()]))
  const kit=installers([],new Map(),{parts,grass:new Texture(),fern:new Texture(),dispose(){}},()=>new Group(),uniform(0))
  const garden:Parameters<typeof kit.plant>[0]={
    trees:[{x:3,y:-.06,z:-2,yaw:0,scale:.4,name:'Pine_B_XL1'},
      {x:-5,y:.2,z:1,yaw:1,scale:.45,name:'Broadleaf_XL1'}],
    plants:(['fern','grass','tuft'] as const).map((name,i)=>({name,x:i-3,y:-.022,z:i+1,size:.6,yaw:0})),
    stones:[{type:'pebble',id:'',p:[1,0,-4],size:[1,1,1],yaw:0}]
  }
  const cut=[true,false]
  const yard=kit.plant(garden,undefined,undefined,undefined,cut)
  const supports=kit.objects()
  supports.update(garden.stones.map(s=>({...s,id:'main'})))
  expect((supports.group.children[0] as InstancedMesh).material).toMatchObject({fog:true})
  expect((yard.group.getObjectByName('pebble') as InstancedMesh).material).toMatchObject({fog:true})
  supports.dispose()
  function origin(name:string){
    const mesh=yard.group.getObjectByName(name) as InstancedMesh
    const m=new Matrix4()
    mesh.getMatrixAt(0,m)
    return new Vector3().setFromMatrixPosition(m.premultiply(mesh.matrixWorld))
  }
  yard.group.updateMatrixWorld(true)
  const base=['fern','grass','tuft','pebble','Cut trunks'].map(name=>({name,point:origin(name)}))
  for(const [dx,dz,y] of [[.3,-.15,-.7],[-.4,.21,-1.2],[0,0,0]]){
    yard.grade(dx,dz,y)
    yard.group.updateMatrixWorld(true)
    for(const {name,point} of base){
      const p=origin(name)
      expect(p.x).toBeCloseTo(point.x)
      expect(p.z).toBeCloseTo(point.z)
      expect(p.y).toBeCloseTo(point.y+dx*point.x+dz*point.z+y,5)
    }
  }
  yard.grade(.25,-.1,-.5)
  cut.reverse()
  yard.update(garden)
  yard.group.updateMatrixWorld(true)
  expect(origin('Cut trunks').y).toBeCloseTo(.2-.25*5-.1-.5,5)
  yard.dispose()
  kit.dispose()
})
