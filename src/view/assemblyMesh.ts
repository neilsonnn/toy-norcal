import {BufferAttribute,BufferGeometry,DynamicDrawUsage,Mesh,type Material} from 'three/webgpu'
import type {Batch} from '../model/joinery'
import type {Building} from '../model/generate'
import type {LifeState,Plan} from '../model/lifetime'
import {agingMesh,movingRoof} from './lifetime'
import {writeFinish} from './finish'
import {assemblyIndex} from './assembly'
import {writeFaceCoordinates} from './breakdown'

// The solver changes the number and order of boards as rooms meet. Keep
// the GPU buffers across edits, increasing capacity only when necessary.
export function assemblyMesh(material:Material,glass=false){
  const mesh=new Mesh(new BufferGeometry(),material)
  mesh.userData.structure=true
  mesh.castShadow=!glass
  mesh.receiveShadow=true
  mesh.frustumCulled=false
  const roof=glass?undefined:movingRoof()
  let capacity=0
  function resize(n:number){
    capacity=2**Math.ceil(Math.log2(Math.max(n,512)))
    const g=new BufferGeometry()
    const buffer=(size:number)=>new BufferAttribute(new Float32Array(capacity*size),size).setUsage(DynamicDrawUsage)
    g.setAttribute('position',buffer(3))
    g.setAttribute('normal',buffer(3))
    g.setAttribute('_surface',buffer(3))
    if(glass)g.setAttribute('_glass',new BufferAttribute(new Float32Array(capacity).fill(1),1))
    else g.setAttribute('_finish',buffer(1))
    g.userData.edgeMask=new Uint8Array(Math.ceil(capacity/3))
    g.setIndex(new BufferAttribute(new Uint32Array(capacity),1).setUsage(DynamicDrawUsage))
    mesh.geometry.dispose()
    mesh.geometry=g
  }
  function edges(masks:Uint8Array){
    const g=mesh.geometry
    g.userData.edgeMask.set(masks)
    if(g.hasAttribute('_faceEdge')){
      const a=g.getAttribute('_faceEdge') as BufferAttribute
      writeFaceCoordinates(masks,a.array as Uint8Array)
      a.clearUpdateRanges()
      a.addUpdateRange(0,masks.length*12)
      a.needsUpdate=true
    }
  }
  // Let the film's original lifetime solver write into the live draw buffers.
  // The number of boards and repairs can change at every sample.
  let cleanup:{building:Building;vertices:number;apply:ReturnType<typeof agingMesh>}|undefined
  function updateLife(b:Building,plan:Plan,frame:LifeState){
    const batch=glass?b.panes:b.solid
    if(!batch.count){mesh.visible=false;return}
    let vertices=0
    const reserve=(count:number)=>{
      vertices=count
      if(count>capacity)resize(count)
    }
    // For the cleanup only the removal fraction changes. Reuse the final
    // landing poses instead of re-solving all the wreckage on every frame.
    if(cleanup?.building===b&&frame.removal>0){
      vertices=cleanup.vertices
      cleanup.apply(frame)
    }else{
      const apply=agingMesh(mesh,batch,b,plan,glass,false,{frame,reserve,roof})
      apply(frame)
      cleanup=frame.removal>0?{building:b,vertices,apply}:undefined
    }
    const g=mesh.geometry
    const finish=g.getAttribute('_finish') as BufferAttribute|undefined
    if(finish){
      writeFinish((finish.array as Float32Array).fill(0,0,vertices),batch)
      finish.needsUpdate=true
    }
    edges(g.userData.edgeMask.subarray(0,vertices/3))
    for(const key of ['position','normal','_surface']){
      const a=g.getAttribute(key) as BufferAttribute
      a.clearUpdateRanges()
      a.addUpdateRange(0,vertices*3)
      a.needsUpdate=true
    }
    g.index!.clearUpdateRanges()
    if(mesh.visible)g.index!.addUpdateRange(0,g.drawRange.count)
  }
  function update(batch:Batch,times:Map<string,number>){
    if(!batch.count){mesh.visible=false;return}
    if(batch.count>capacity)resize(batch.count)
    const g=mesh.geometry
    function upload(name:string,data:Float32Array){
      const a=g.getAttribute(name) as BufferAttribute
      a.array.set(data)
      a.clearUpdateRanges()
      a.addUpdateRange(0,data.length)
      a.needsUpdate=true
    }
    upload('position',batch.position)
    upload('normal',batch.normal)
    upload('_surface',batch.surface)
    const finish=g.getAttribute('_finish') as BufferAttribute|undefined
    const index=g.index!
    const count=assemblyIndex(batch,times,index.array as Uint32Array,
      (finish?.array as Float32Array|undefined)?.fill(0,0,batch.count))
    if(finish)finish.needsUpdate=true
    edges(batch.edgeMask)
    index.clearUpdateRanges()
    if(count)index.addUpdateRange(0,count)
    index.needsUpdate=true
    g.setDrawRange(0,count)
    mesh.visible=count>0
  }
  return {mesh,update,updateLife,resetLife:()=>{roof?.reset();cleanup=undefined}}
}
