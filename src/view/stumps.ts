import {BufferAttribute,BufferGeometry,InstancedMesh,Object3D,type Group} from 'three/webgpu'
import type {Palette} from '../autoroad/palette'
import {propMaterial} from '../autoroad/surface'
import type {clearing} from '../model/clearing'
import {Batch,shadowWood,trim,wood} from '../model/joinery'
import {tau,type P} from '../model/math'

type Clearing=ReturnType<typeof clearing>

function cutTrunk(){
  // Longer lobes in the bottom ring form the roots. The thin lip of bark
  // follows a sloping cut and breaks away on one side.
  const b=new Batch(240)
  const roots=[1.44,1.27,2.24,1.35,1.22,1.85,1.31,1.38,2.08,1.25]
  const ring=roots.map((flare,i)=>{
    const angle=tau*i/roots.length,x=Math.cos(angle),z=Math.sin(angle)
    const r=1+.07*Math.sin(i*3.7)
    const point=(radius:number,y:number):P=>[x*radius,y,z*radius]
    const cut=1+.08*x-.05*z
    return [point(flare,-.09),point(r*1.1,.49),point(r,cut+(i===6?-.16:.025)),point(.83*r,cut)]
  })
  for(let i=0;i<ring.length;i++){
    const a=ring[i],beyond=ring[(i+1)%ring.length]
    const grain=.95+.12*Math.sin(i*4)
    for(let j=0;j<3;j++){
      const tone=j===0?shadowWood:wood
      b.triangle('stump','Details',a[j],a[j+1],beyond[j+1],tone,grain)
      b.triangle('stump','Details',a[j],beyond[j+1],beyond[j],tone,grain)
    }
    b.triangle('stump','Details',[0,1,0],beyond[3],a[3],trim,1.12)
  }
  b.finish()
  const g=new BufferGeometry()
  g.setAttribute('position',new BufferAttribute(b.position,3))
  g.setAttribute('normal',new BufferAttribute(b.normal,3))
  g.setAttribute('_surface',new BufferAttribute(b.surface,3))
  g.setAttribute('_finish',new BufferAttribute(new Float32Array(b.count),1))
  return g
}

// One draw for all cut trunks. Keep them out of the grove's framing bounds.
export function stumps(group:Group,palette?:Palette){
  const transform=new Object3D()
  const geometry=cutTrunk(),material=propMaterial(false,undefined,undefined,palette)
  material.fog=false
  // Preserve the cut angle. Only the root moves when the grade changes.
  const roots:number[]=[]
  let slopeX=0,slopeZ=0
  function grade(dx:number,dz:number){
    if(slopeX===dx&&slopeZ===dz)return
    slopeX=dx
    slopeZ=dz
    if(!mesh?.visible)return
    const m=mesh.instanceMatrix.array
    for(let i=0;i<mesh.count;i++){
      const j=i*16+12
      m[j+1]=roots[i]+dx*m[j]+dz*m[j+2]
    }
    mesh.instanceMatrix.needsUpdate=true
  }
  let mesh:InstancedMesh|undefined
  function update(trees:Clearing['trees'],mask:readonly boolean[]){
    if(!trees.length||!mask.some(Boolean)){
      if(mesh)mesh.visible=false
      return
    }
    if(!mesh||mesh.instanceMatrix.count<trees.length){
      mesh?.removeFromParent()
      mesh?.dispose()
      mesh=new InstancedMesh(geometry,material,trees.length)
      mesh.name='Cut trunks'
      mesh.frustumCulled=false
      mesh.castShadow=mesh.receiveShadow=true
      group.add(mesh)
    }
    let count=0
    for(let i=0;i<trees.length;i++){
      if(!mask[i])continue
      const t=trees[i]
      // Approximate trunk radii just above the flared feet of the source meshes.
      const radius=t.scale*(t.name==='Pine_B_XL1'?.49:.61)
      const height=.19+radius*(.94+.27*Math.cos(t.yaw*3))
      roots[count]=t.y??0
      transform.position.set(t.x,roots[count]+slopeX*t.x+slopeZ*t.z,t.z)
      transform.rotation.y=t.yaw
      transform.scale.set(radius,height,radius)
      transform.updateMatrix()
      mesh.setMatrixAt(count++,transform.matrix)
    }
    mesh.count=count
    mesh.visible=count>0
    mesh.instanceMatrix.needsUpdate=true
    mesh.boundingSphere=null
  }
  return {update,grade,dispose(){
    mesh?.removeFromParent()
    mesh?.dispose()
    geometry.dispose()
    material.dispose()
  }}
}
