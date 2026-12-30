import {
  BufferAttribute, BufferGeometry, Group, InstancedBufferAttribute, InstancedMesh, Mesh,
  type Material, type MeshStandardNodeMaterial, type Node, Vector3, Object3D,
} from 'three/webgpu'
import {attribute,vec3} from 'three/tsl'
import type {Palette} from '../autoroad/palette'
import { propMaterial } from '../autoroad/surface'
import type { Model } from '../autoroad/catalog'
import { undergrowth, type SiteAssets, type SiteClock } from '../autoroad/groundcover'
import { stonePart } from '../autoroad/level'
import type { Placement } from '../autoroad/layout'
import { stageIndex } from '../model/assembly'
import type { Batch, Rock, Prop } from '../model/joinery'
import {stumps} from './stumps'
import type { clearing } from '../model/clearing'

export function boards<M extends Material>(batch:Batch,material:M,glass=false) {
  if(!batch.count)return
  const g=new BufferGeometry()
  g.setAttribute('position',new BufferAttribute(batch.position,3))
  g.setAttribute('normal',new BufferAttribute(batch.normal,3))
  g.setAttribute('_surface',new BufferAttribute(batch.surface,3))
  if(glass)g.setAttribute('_glass',new BufferAttribute(new Float32Array(batch.count).fill(1),1))
  const order=stageIndex(batch)
  g.setIndex(new BufferAttribute(order.index,1))
  g.userData.stops=order.stops
  g.userData.edgeMask=batch.edgeMask
  g.computeBoundingBox()
  const mesh=new Mesh(g,material)
  mesh.castShadow=!glass
  mesh.receiveShadow=true
  mesh.name=glass?'Glazing':'Timber & steel'
  mesh.userData.structure=true
  return mesh
}
type Clearing=ReturnType<typeof clearing>

export function installers(models:Model[],kit:Map<string,BufferGeometry>,assets:SiteAssets,grove:(placements:Placement[])=>Group,time:SiteClock,palette?:Palette,terrainAt?:(xz:Node)=>Node) {
  const finish=propMaterial(true)
  finish.fog=false
  // Foundation stones follow the same height fade as the posts they carry.
  // The same rock model can also appear as loose gravel in the yard.
  const footingFinish=propMaterial(true)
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
  function objects(stoneMaterial=footingFinish) {
    const group=new Group()
    const batches=new Map<string,InstancedMesh>()
    const discard=(mesh:InstancedMesh)=>{
      group.remove(mesh)
      mesh.dispose()
      mesh.geometry.dispose()
    }
    const parts=new Map<string,(Rock|Prop)[]>()
    function append(item:Rock|Prop){
      let list=parts.get(item.type)
      if(!list){list=[];parts.set(item.type,list)}
      list.push(item)
    }
    function update(rocks:Rock[],props?:Prop[]){
      for(const list of parts.values())list.length=0
      for(const rock of rocks)append(rock)
      if(props)for(const prop of props)append(prop)
      for(const m of batches.values())m.visible=false
      for(const [name,items] of parts) {
        if(!items.length)continue
        const {geometry,size}=source(name)
        let mesh=batches.get(name)
        if(!mesh || mesh.instanceMatrix.count<items.length) {
          if(mesh)discard(mesh)
          const capacity=Math.max(8,2**Math.ceil(Math.log2(items.length)))
          const g=geometry.clone()
          g.setAttribute('stoneTone',new InstancedBufferAttribute(new Float32Array(capacity).fill(1),1))
          mesh=new InstancedMesh(g,'size' in items[0]?stoneMaterial:finish,capacity)
          mesh.name=name
          mesh.receiveShadow=mesh.castShadow=true
          group.add(mesh)
          batches.set(name,mesh)
        }
        mesh.visible=true
        mesh.count=items.length
        const tone=mesh.geometry.getAttribute('stoneTone')
        let stained=false
        for(let i=0;i<items.length;i++) {
          const item=items[i]
          transform.position.fromArray(item.p)
          const prop='scale' in item?item:undefined
          const shade=prop?.tone??1
          if(Math.abs(tone.getX(i)-shade)>.001){tone.setX(i,shade);stained=true}
          transform.rotation.set(0,item.yaw,prop?.tilt??0,'YZX')
          if('size' in item)transform.scale.fromArray(item.size).divide(size)
          else transform.scale.setScalar(item.scale)
          transform.updateMatrix()
          mesh.setMatrixAt(i,transform.matrix)
        }
        if(stained)tone.needsUpdate=true
        mesh.instanceMatrix.needsUpdate=true
        mesh.boundingSphere=null
      }
    }
    function dispose(){
      for(const mesh of batches.values())discard(mesh)
      batches.clear()
      parts.clear()
      group.removeFromParent()
    }
    return {group,update,dispose}
  }
  /** A single seeded clearing has a fixed sequence of plants and source
   * trees. Refit their positions to the new grade without generating shaders.
   * Always use the original positions to avoid accumulating rounding error. */
  function plant(initial:Clearing,visible?:boolean[],coverVisible?:boolean[],scraps?:Mesh<BufferGeometry,MeshStandardNodeMaterial>,cut?:readonly boolean[]) {
    // Keep a dedicated material even when the first frame has no visible gravel.
    const gravel=propMaterial(true)
    const rocks=objects(gravel)
    let stones=initial.stones
    rocks.update(stones)
    const trees=grove(initial.trees)
    // A single ground transform sits above the instance matrices so that
    // every plant, pebble and offcut follows the plane, including shadows.
    const soil=new Group().add(rocks.group)
    soil.matrixAutoUpdate=false
    const group=new Group().add(soil,trees)
    if(scraps)soil.add(scraps)
    const plants=undergrowth(soil,initial.plants,assets,time,palette)
    const cover=soil.children.filter((o):o is InstancedMesh<BufferGeometry,MeshStandardNodeMaterial>=>o instanceof InstancedMesh)
    const yardMaterials=[gravel,...cover.map(mesh=>mesh.material)]
    if(scraps)yardMaterials.push(scraps.material)
    // Translate entire trunks by their root height, preserving upright
    // crowns in the wind. The reflected grove keeps its own materials.
    const rootLift=terrainAt&&vec3(0,terrainAt(attribute('treeBase','vec4').xz),0)
    const foliage=trees.children.map((tree,i)=>{
      const mesh=tree as Mesh<BufferGeometry,MeshStandardNodeMaterial>
      const g=mesh.geometry
      if(rootLift){
        mesh.material=mesh.material.clone()
        mesh.material.positionNode=mesh.material.positionNode!.add(rootLift)
        mesh.frustumCulled=false
      }
      yardMaterials.push(mesh.material)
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
    const remains=cut&&stumps(group,palette)
    function grade(dx:number,dz:number,y:number){
      // The original site slope is already in the placement data.
      group.position.y=y
      soil.matrix.set(1,0,0,0, dx,1,dz,0, 0,0,1,0, 0,0,0,1)
      soil.matrixWorldNeedsUpdate=true
      remains?.grade(dx,dz)
    }
    if(cut)remains?.update(initial.trees,cut)
    function update(yard:Clearing,visible?:boolean[],coverVisible?:boolean[]) {
      if(cut)remains?.update(yard.trees,cut)
      if(stones!==yard.stones){stones=yard.stones;rocks.update(stones)}
      for(const move of foliage)move(yard,visible)
      for(const move of ground)move(yard,coverVisible)
    }
    if(visible)for(const move of foliage)move(initial,visible)
    if(coverVisible)for(const move of ground)move(initial,coverVisible)
    // All visible yard surfaces use the building's world-height gradient.
    // Cover printing bypasses it here without changing footings or reflections.
    function fadeYard(enabled:boolean){
      for(const material of yardMaterials){
        if(material.fog===enabled)continue
        material.fog=enabled
        material.needsUpdate=true
      }
    }
    return {group,trees,grade,update,fadeYard,dispose(){
      remains?.dispose()
      scraps?.geometry.dispose()
      rocks.dispose()
      gravel.dispose()
      trees.traverse(o=>{if(o instanceof Mesh){o.geometry.dispose();if(rootLift)o.material.dispose()}})
      plants()
      for(const child of cover)child.dispose()
      group.removeFromParent()
    }}
  }
  return {objects,plant,dispose(){
    finish.dispose()
    footingFinish.dispose()
    for(const {geometry} of sources.values())geometry.dispose()
  }}
}
