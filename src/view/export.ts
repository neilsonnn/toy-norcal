import {
  BufferAttribute,BufferGeometry,DoubleSide,Float32BufferAttribute,Group,
  Mesh,MeshStandardMaterial,Scene,type Material
} from 'three'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import type {Design} from '../model/recipe'
import {generate} from '../model/generate'
import type {Batch} from '../model/joinery'
import {loadKit,loadModels} from '../autoroad/catalog'
import {stonePart} from '../autoroad/level'

export const filename=(d:Design)=>d.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'norcal'
export function download(blob:Blob,name:string){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),20000)
}
/** Retain the physical palette in conventional glTF PBR attributes. A static
 * asset has glass with transmission via alpha, without the live forest. */
export async function modelFile(d:Design,raw=false) {
  const data=generate(d),exporter=new GLTFExporter()
  const root=new Group()
  root.name=d.name
  root.userData.seed=d.seed
  const parent=new Map(d.parts.map(p=>{
    const g=new Group()
    g.name=p.id+' '+p.name
    root.add(g)
    return [p.id,g]
  }))
  const mats=new Map<string,MeshStandardMaterial>()
  const geometry=new Set<BufferGeometry>()
  function surface(m:number,r:number,glass=false){
    const name=raw?'AutoRoad':glass?'Glass':m===0?'Timber '+r:'Metal '+r
    if(!mats.has(name)){
      const mat=new MeshStandardMaterial({vertexColors:!raw,metalness:m,roughness:r,transparent:glass,opacity:glass?0.43:1})
      if(!glass)mat.side=DoubleSide
      mat.name=name
      mats.set(name,mat)
    }
    return mats.get(name)!
  }
  function pack(g:BufferGeometry,pane:boolean,name:string) {
    const values=g.getAttribute('_surface')
    const list:Material[]=[]
    const colors=new Float32Array(values.count*3)
    g.clearGroups()
    for(let i=0;i<values.count;i++){
      const gray=pane?0.54:values.getX(i)
      colors.fill(gray,i*3,i*3+3)
    }
    if(!raw){
      const index=g.getIndex()
      const n=index?.count??values.count
      const groups=new Map<Material,number[]>()
      for(let i=0;i<n;i+=3){
        const a=index?.getX(i)??i
        const material=surface(Math.round(values.getY(a)*100)/100,Math.round(values.getZ(a)*100)/100,pane)
        let bucket=groups.get(material)
        if(!bucket){bucket=[];groups.set(material,bucket)}
        bucket.push(a,index?.getX(i+1)??(i+1),index?.getX(i+2)??(i+2))
      }
      const faces:number[]=[]
      for(const [material,bucket] of groups){
        g.addGroup(faces.length,bucket.length,list.length)
        for(const n of bucket)faces.push(n)
        list.push(material)
      }
      g.setIndex(faces)
      g.setAttribute('color',new BufferAttribute(colors,3))
      g.deleteAttribute('_surface')
    } else {
      g.setAttribute('surface',values)
      g.deleteAttribute('_surface')
      if(pane)g.setAttribute('glass',new Float32BufferAttribute(new Float32Array(values.count).fill(1),1))
      if(!g.index)g.setIndex(Array.from({length:values.count},(_,i)=>i))
    }
    const m=new Mesh(g,raw?surface(0,0.89):list)
    m.name=name
    geometry.add(g)
    return m
  }
  function collect(batch:Batch,pane:boolean){
    const ranges=new Map<string,typeof batch.ranges>()
    for(const r of batch.ranges){
      const key=r.id+' '+r.stage
      if(!ranges.has(key))ranges.set(key,[])
      ranges.get(key)!.push(r)
    }
    for(const cuts of ranges.values()){
      const g=new BufferGeometry()
      const count=cuts.reduce((n,x)=>n+x.count,0)
      for(const key of ['position','normal','surface'] as const){
        const values=new Float32Array(count*3)
        let i=0
        for(const {start,count} of cuts){
          values.set(batch[key].subarray(start*3,(start+count)*3),i)
          i+=count*3
        }
        g.setAttribute(key==='surface'?'_surface':key,new BufferAttribute(values,3))
      }
      const m=pack(g,pane,cuts[0].stage+(pane?' glass':''))
      parent.get(cuts[0].id)!.add(m)
    }
  }
  collect(data.solid,false)
  collect(data.panes,true)
  const signal=new AbortController().signal
  const [models,kit]=await Promise.all([loadModels(signal),loadKit(signal)])
  try{
    for(const rock of data.rocks) {
      const g=stonePart(models.find(m=>m.name===rock.type)!.geometry)
      g.computeBoundingBox()
      const {min,max}=g.boundingBox!
      const mesh=pack(g,false,'Pier')
      mesh.scale.set(rock.size[0]/(max.x-min.x),rock.size[1]/(max.y-min.y),rock.size[2]/(max.z-min.z))
      mesh.rotation.y=rock.yaw
      mesh.position.set(...rock.p)
      parent.get(rock.id)!.add(mesh)
    }
    for(const p of data.props) {
      const g=kit.get(p.type)!.clone()
      const mesh=pack(g,false,p.type)
      mesh.scale.setScalar(p.scale);mesh.rotation.y=p.yaw;mesh.position.set(...p.p)
      parent.get(p.id)!.add(mesh)
    }
    const flat=new Scene()
    if(raw) {
      const all:Mesh[]=[]
      root.updateMatrixWorld(true)
      root.traverse(o=>{if(o instanceof Mesh)all.push(o)})
      for(const [i,m] of all.entries()){
        m.geometry.applyMatrix4(m.matrixWorld)
        m.position.set(0,0,0);m.rotation.set(0,0,0);m.scale.set(1,1,1)
        m.name='MD'+String(i).padStart(3,'0')+m.name.replace(/\W/g,'')
        flat.add(m)
      }
    }
    const glb=await exporter.parseAsync(raw?flat:root,{binary:true,onlyVisible:true})
    const blob=new Blob([glb as ArrayBuffer],{type:'model/gltf-binary'})
    if(raw) return await new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob()
    return blob
  }finally{
    for(const g of geometry)g.dispose()
    for(const m of models)m.geometry.dispose()
    for(const g of kit.values())g.dispose()
    for(const m of mats.values())m.dispose()
  }
}
