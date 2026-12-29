import {expect,it} from 'vitest'
import {BoxGeometry,Group,InstancedMesh,Matrix4,Texture,Vector3} from 'three/webgpu'
import {uniform} from 'three/tsl'
import {installers} from '../src/view/meshes'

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
  const yard=kit.plant(garden,undefined,undefined,undefined,undefined,cut)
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
