import {
  BufferAttribute, BufferGeometry, Group, InstancedBufferAttribute, InstancedMesh, Mesh,
  type Material, Vector3, Object3D,
} from 'three/webgpu'
import type {Palette} from '../autoroad/palette'
import { propMaterial } from '../autoroad/surface'
import type { Model } from '../autoroad/catalog'
import { undergrowth, type SiteAssets, type SiteClock } from '../autoroad/groundcover'
import { stonePart } from '../autoroad/level'
import type { Placement } from '../autoroad/layout'
import { stageIndex } from '../model/assembly'
import type { Batch, Rock, Prop } from '../model/joinery'
import type { clearing } from '../model/clearing'

export function boards(batch:Batch,material:Material,glass=false) {
  if(!batch.count)return
  const g=new BufferGeometry()
  g.setAttribute('position',new BufferAttribute(batch.position,3))
  g.setAttribute('normal',new BufferAttribute(batch.normal,3))
  g.setAttribute('_surface',new BufferAttribute(batch.surface,3))
  if(glass)g.setAttribute('_glass',new BufferAttribute(new Float32Array(batch.count).fill(1),1))
  const order=stageIndex(batch)
  g.setIndex(new BufferAttribute(order.index,1))
  g.userData.stops=order.stops
  g.computeBoundingBox()
  const mesh=new Mesh(g,material)
  mesh.castShadow=!glass
  mesh.receiveShadow=true
  mesh.name=glass?'Glazing':'Timber & steel'
  mesh.userData.structure=true
  return mesh
}
type Clearing=ReturnType<typeof clearing>

export function installers(models:Model[],kit:Map<string,BufferGeometry>,assets:SiteAssets,grove:(placements:Placement[])=>Group,time:SiteClock,palette?:Palette) {
  const finish=propMaterial(true)
  const sources=new Map<string,{geometry:BufferGeometry,size:Vector3}>()
  const transform=new Object3D()
  function source(name:string) {
    let item=sources.get(name)
    if(!item) {
      const part=models.find(m=>m.name===name)
      const geometry=part?stonePart(part.geometry):(assets.parts.get(name)??kit.get(name))!.clone()
      geometry.computeBoundingBox()
      item={geometry,size:geometry.boundingBox!.getSize(new Vector3())}
      sources.set(name,item)
    }
    return item
  }
  /** Keep instance buffers and shader bindings alive during edits. Only a
   * change of asset or excess capacity calls for another draw object. */
  function objects() {
    const group=new Group()
    const batches=new Map<string,InstancedMesh>()
    const discard=(mesh:InstancedMesh)=>{
      group.remove(mesh)
      mesh.dispose()
      mesh.geometry.dispose()
    }
    function update(rocks:Rock[],props:Prop[]=[]){
      const parts=new Map<string,(Rock|Prop)[]>()
      for(const item of [...rocks,...props]){
        let list=parts.get(item.type)
        if(!list){list=[];parts.set(item.type,list)}
        list.push(item)
      }
      for(const m of batches.values())m.visible=false
      for(const [name,items] of parts) {
        const {geometry,size}=source(name)
        let mesh=batches.get(name)
        if(!mesh || mesh.instanceMatrix.count<items.length) {
          if(mesh)discard(mesh)
          const capacity=Math.max(8,2**Math.ceil(Math.log2(items.length)))
          const g=geometry.clone()
          g.setAttribute('stoneTone',new InstancedBufferAttribute(new Float32Array(capacity).fill(1),1))
          mesh=new InstancedMesh(g,finish,capacity)
          mesh.name=name
          mesh.receiveShadow=mesh.castShadow=true
          group.add(mesh)
          batches.set(name,mesh)
        }
        mesh.visible=true
        mesh.count=items.length
        for(let i=0;i<items.length;i++) {
          const item=items[i]
          transform.position.fromArray(item.p)
          transform.rotation.set(0,item.yaw,0,'YZX')
          if('size' in item)transform.scale.fromArray(item.size).divide(size)
          else transform.scale.setScalar(item.scale)
          transform.updateMatrix()
          mesh.setMatrixAt(i,transform.matrix)
        }
        mesh.instanceMatrix.needsUpdate=true
        mesh.boundingSphere=null
      }
    }
    function dispose(){
      for(const mesh of batches.values())discard(mesh)
      batches.clear()
      group.removeFromParent()
    }
    return {group,update,dispose}
  }
  /** A single seeded clearing has a fixed sequence of plants and source
   * trees. Refit their positions to the new grade without generating shaders.
   * Always use the original positions to avoid accumulating rounding error. */
  function plant(initial:Clearing,visible?:boolean[],coverVisible?:boolean[],births?:number[],scraps?:Mesh) {
    const rocks=objects()
    rocks.update(initial.stones)
    const trees=grove(initial.trees)
    const group=new Group().add(rocks.group,trees)
    if(scraps)group.add(scraps)
    const plants=undergrowth(group,initial.plants,assets,time,palette)
    const cover=group.children.filter((o):o is InstancedMesh=>o instanceof InstancedMesh)
    const foliage=trees.children.map((tree,i)=>{
      const g=(tree as Mesh).geometry as BufferGeometry
      const pine=i===0&&initial.trees.some(t=>t.name.startsWith('Pine'))
      const position=g.getAttribute('position'),pivot=g.getAttribute('treeBase')
      const initialPosition=position.array.slice()
      // landscape merges indexed models in planting order within each species.
      // Keep all vertices for framing. Only repack indices when a trunk is covered.
      const index=g.index!,original=index.array.slice()
      let vertex=0,offset=0
      const spans=initial.trees.flatMap((t,j)=>{
        if(t.name.startsWith('Pine')!==pine)return []
        const model=models.find(m=>m.name===t.name)!.geometry
        const start=vertex,first=offset
        vertex+=model.getAttribute('position').count
        offset+=model.index!.count
        return [{j,t:{...t},last:{...t},start,end:vertex,first,limit:offset,shown:true}]
      })
      g.setDrawRange(0,index.count)
      const birth=g.getAttribute('treeBirth')
      if(births&&birth)for(const {j,start,end} of spans)birth.array.fill(births[j],start,end)
      return (yard:Clearing,visible?:boolean[])=>{
        let moved=false,changed=false
        for(const span of spans){
          const {t,j,last,start,end}=span
          const show=visible?.[j]??true
          if(show!==span.shown){span.shown=show;changed=true}
          const next=yard.trees[j]
          if(last.x===next.x&&(last.y??0)===(next.y??0)&&last.z===next.z&&last.scale===next.scale)continue
          moved=true
          last.x=next.x;last.y=next.y;last.z=next.z;last.scale=next.scale
          const k=next.scale/t.scale
          for(let v=start;v<end;v++) {
            const x=(initialPosition[v*3]-t.x)*k+next.x
            const y=(initialPosition[v*3+1]-(t.y??0))*k+(next.y??0)
            const z=(initialPosition[v*3+2]-t.z)*k+next.z
            position.setXYZ(v,x,y,z)
            pivot.setXYZW(v,next.x,next.y??0,next.z,1/next.scale)
          }
        }
        if(moved){
          position.needsUpdate=pivot.needsUpdate=true
          g.boundingSphere=null
        }
        if(changed){
          let count=0
          for(const {shown,first,limit} of spans)if(shown){
            index.array.set(original.subarray(first,limit),count)
            count+=limit-first
          }
          g.setDrawRange(0,count)
          index.needsUpdate=true
        }
      }
    })
    const ground=cover.map(mesh=>{
      const slots=initial.plants.filter(p=>p.name===mesh.name).map(p=>({...p}))
      const sizes=mesh.geometry.getAttribute('plantSize')
      return (yard:Clearing,visible?:boolean[])=>{
        let count=0,moved=false,resized=false
        for(let j=0;j<yard.plants.length;j++){
          const p=yard.plants[j]
          if(p.name!==mesh.name||visible?.[j]===false)continue
          const i=count++,last=slots[i]
          if(last.x===p.x&&last.y===p.y&&last.z===p.z&&last.yaw===p.yaw&&last.size===p.size)continue
          // Compact the wind attribute alongside the visible instance matrices.
          if(last.size!==p.size){sizes.setX(i,p.size);resized=true}
          Object.assign(last,p)
          moved=true
          transform.position.set(p.x,p.y-0.026,p.z)
          transform.rotation.set(0,p.yaw,0)
          transform.scale.set(p.size,p.size*(p.name==='fern'?1:0.73),p.size)
          transform.updateMatrix()
          mesh.setMatrixAt(i,transform.matrix)
        }
        if(moved)mesh.instanceMatrix.needsUpdate=true
        if(resized)sizes.needsUpdate=true
        if(moved||mesh.count!==count)mesh.boundingSphere=null
        mesh.count=count
      }
    })
    function update(yard:Clearing,visible?:boolean[],coverVisible?:boolean[]) {
      rocks.update(yard.stones)
      for(const move of foliage)move(yard,visible)
      for(const move of ground)move(yard,coverVisible)
    }
    if(visible)for(const move of foliage)move(initial,visible)
    if(coverVisible)for(const move of ground)move(initial,coverVisible)
    return {group,trees,update,dispose(){
      scraps?.geometry.dispose()
      rocks.dispose()
      trees.traverse(o=>{if(o instanceof Mesh)o.geometry.dispose()})
      plants()
      for(const child of cover)child.dispose()
      group.removeFromParent()
    }}
  }
  return {objects,plant,dispose(){
    finish.dispose()
    for(const {geometry} of sources.values())geometry.dispose()
  }}
}
